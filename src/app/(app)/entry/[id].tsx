import * as DocumentPicker from "expo-document-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { useSession } from "@/features/account/session";
import { listGenres, type Genre } from "@/features/calls/api";
import { listWorks, type Work } from "@/features/manuscripts/api";
import { getOpenCall, type OpenCall } from "@/features/submissions/catalogue-api";
import { getContact, saveContact, uploadMaterial } from "@/features/submissions/api";
import { normalizePhone, isEmail } from "@/features/submissions/contact";
import { newIdempotencyKey } from "@/features/submissions/batch";
import { supabase } from "@/lib/supabase";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";

type Selection = Record<string,string>;
const section = {gap:space.sm,marginVertical:space.sm};
const heading = {fontFamily:fonts.heading,fontSize:20,color:colors.ink};
export default function Entry() {
  const {id,versionId} = useLocalSearchParams<{id:string;versionId?:string}>();
  const user = useSession()?.userId;
  const {t,i18n} = useTranslation();
  const label = (key:string)=>t("publisher.announcement."+key);
  const [call,setCall] = useState<OpenCall|null>(null);
  const [works,setWorks] = useState<Work[]>([]);
  const [genres,setGenres] = useState<Genre[]>([]);
  const [account,setAccount] = useState<Record<string,string>>({});
  const [contactDraft,setContactDraft] = useState<Record<string,string>>({});
  const [selected,setSelected] = useState<Record<string,Selection>>({});
  const [answers,setAnswers] = useState<Selection>({});
  const [files,setFiles] = useState<Record<string,string>>({});
  const [accepted,setAccepted] = useState(false);
  const [busy,setBusy] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState("");
  const [requestKey] = useState(newIdempotencyKey);
  useFocusEffect(useCallback(()=>{
    if (!user) return;
    let active=true;
    Promise.all([getOpenCall(id),listWorks(user),getContact(),listGenres(),
      supabase.from("profiles").select("display_name,pen_name").eq("id",user).single()]).then(([c,w,contact,g,profile])=>{
      if(!active) return;
      if(profile.error || !c?.announcement) throw Error();
      setCall(c);setWorks(w);setGenres(g);setAccount({name:profile.data.display_name,penName:profile.data.pen_name??"",email:contact.contact_email,phone:contact.phone??""});
      if(versionId) {
        const work=w.find(item=>item.versions.some(v=>v.id===versionId));
        if(work) setSelected(previous=>Object.keys(previous).length ? previous : {[work.id]:{version:versionId,creation:c.announcement?.works[0]?.creation??""}});
      }
    }).catch(()=>{if(active)setError(t("errors.network"));});
    return ()=>{active=false;};
  },[id,user,t,versionId]));
  const a=call?.announcement;
  const conditions=a?.conditions??{};
  function update(work:string,key:string,value:string) {
    setSelected(prev=>({...prev,[work]:{...prev[work],[key]:value}}));
  }
  async function pick(key:string,work?:string) {
    setError("");setBusy(true);
    try {
      const result=await DocumentPicker.getDocumentAsync({type:"application/pdf"});
      if(result.canceled)return;
      const asset=result.assets[0];
      const path=await uploadMaterial(asset);
      if(work) update(work,key,path); else setAnswers(prev=>({...prev,[key]:path}));
      setFiles(prev=>({...prev,[(work??"")+key]:asset.name}));
    } catch {setError(t("errors.generic"));} finally {setBusy(false);}
  }
  function file(key:string,work?:string) {
    return <Button key={key} variant="secondary" disabled={busy} label={[label(key),files[(work??"")+key]??"PDF"].join(" · ")} onPress={()=>void pick(key,work)} />;
  }
  async function send() {
    setBusy(true);setError("");
    try {
      const {error:err}=await supabase.rpc("send_literary_entry",{call_id:id,works:Object.values(selected),answers,accepted,request_key:requestKey});
      if(err) {
        const reasons=["already_entered","missing_material","invalid_length","invalid_creation","invalid_genre","duplicate_active","call_not_open","blocked","resubmission_not_allowed"];
        setError(err.message.startsWith("missing_") && !reasons.includes(err.message) ? t("publisher.entry.missing") : reasons.includes(err.message)?t("publisher.entry."+err.message):t("errors.generic"));
      } else setSent(true);
    } catch {setError(t("submit.unknownResult"));} finally {setBusy(false);}
  }
  async function storeContact(key:string) {
    const input=contactDraft[key]??"";
    const value=key==="phone"?normalizePhone(input):isEmail(input)?input.trim():null;
    if(!value||!user)return setError(t(key==="phone"?"submit.phoneInvalid":"submit.emailInvalid"));
    try {await saveContact(user,key==="phone"?{phone:value}:{contact_email:value});setAccount(p=>({...p,[key]:value}));setError("");}
    catch {setError(t("submit.contactSaveFailed"));}
  }
  const missing=a?.author.some(k=>k!=="portfolio"&&!account[k]);
  return <Screen title={call?.title??t("submit.sendToCall")} backLabel={t("common.back")}>
    {error?<ErrorText>{error}</ErrorText>:null}
    {sent?<Text style={heading}>{t("publisher.entry.received")}</Text>:a&&call?<>
      <Text style={heading}>{label("step2")}</Text>
      {a.author.filter(k=>k!=="portfolio").map(key=><View key={key}>
        <Text>{label(key)} · {account[key]||t("publisher.entry.missing")}</Text>
        {!account[key]&&(key==="phone"||key==="email"?<>
          <TextField label={label(key)} value={contactDraft[key]??""} onChangeText={value=>setContactDraft(p=>({...p,[key]:value}))}/>
          <Button label={t("common.save")} onPress={()=>void storeContact(key)} />
        </>:<Button label={t("profile.editProfile")} onPress={()=>router.push("/profile-edit")} />)}
      </View>)}
      {["authorIntro","age","location","debut","letter"].filter(k=>k==="authorIntro"?call.req_author_intro:conditions[k]?.trim()).map(key=>
        <TextField key={key} label={label(key)} hint={conditions[key]} value={answers[key]??""} onChangeText={value=>setAnswers(p=>({...p,[key]:value}))} />)}
      {a.author.includes("portfolio")&&file("portfolio")}
      {!!conditions.documents&&file("documents")}
      <Text style={heading}>{label("step3")}</Text>
      {!works.some(w=>w.versions.length>0)&&<Button label={t("manuscripts.uploadNew")} onPress={()=>router.push("/upload")} />}
      {works.filter(w=>w.versions.length).map(w=>{
        const item=selected[w.id];
        const rule=a.works.find(r=>r.creation===item?.creation);
        return <View style={section} key={w.id}>
          <Checkbox label={w.title} checked={!!item} onChange={on=>setSelected(prev=>{
            const next={...prev}; if(on)next[w.id]={version:w.main_version_id??w.versions[0].id,creation:a.works[0]?.creation??""};else delete next[w.id];return next;
          })}/>
          {item&&<>
            {w.versions.map((v,i)=><Checkbox key={v.id} label={v.label||"v"+(w.versions.length-i)} checked={v.id===item.version} onChange={()=>update(w.id,"version",v.id)} />)}
            {a.works.map(r=><Checkbox key={r.creation} label={r.creation+" · "+label("maximum")+": "+r.maximum} checked={r.creation===item.creation} onChange={()=>update(w.id,"creation",r.creation)} />)}
            {rule&&(rule.minimumLength||rule.maximumLength)?<TextField label={label(rule.unit)} hint={[rule.minimumLength&&"≥ "+rule.minimumLength,rule.maximumLength&&"≤ "+rule.maximumLength].filter(Boolean).join(" · ")}
              value={item.length??""} onChangeText={value=>update(w.id,"length",value)} />:null}
            {call.req_genre&&genres.filter(g=>!call.genre_ids.length||call.genre_ids.includes(g.id)).map(g=><Checkbox key={g.id} label={i18n.language==="ro"?g.name_ro:g.name_en} checked={item.genre===g.id} onChange={()=>update(w.id,"genre",g.id)}/>)}
            {call.req_synopsis&&file("synopsis",w.id)}{call.req_sample&&file("sample",w.id)}{!!conditions.chapters&&file("chapters",w.id)}
          </>}
        </View>;
      })}
      <Text>{t(call.sharing_policy==="author_controlled"?"submit.sharingAuthorControlled":call.sharing_policy==="synopsis_approval"?"submit.sharingSynopsisApproval":"submit.sharingApproval",{publisher:call.publisher_name})}</Text>
      {Object.values(conditions).filter(Boolean).map((text,index)=><Text key={index}>{text}</Text>)}
      <Checkbox label={[t("submit.declaration"),t("publisher.entry.accept")].join(" ")} checked={accepted} onChange={setAccepted}/>
      <Button label={t("publisher.entry.send")} busy={busy} disabled={missing||!accepted||!Object.keys(selected).length} onPress={()=>void send()}/>
    </>:null}
  </Screen>;
}
