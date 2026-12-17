import { useState } from "react";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Modal, Text, View } from "react-native";
import { BookReader } from "@/features/manuscripts/book-reader";
import { Button } from "@/ui/button";
import { ListRow } from "@/ui/list-row";
import { colors,fonts,space } from "@/ui/theme";

export type LiteraryEntry = {
 id:string; title:string; opened:boolean;
 identity:Record<string,string>; answers:Record<string,string>;
 works:{title:string;creation:string;status:string;files:{id:string;kind:string}[]}[];
};
export function LiteraryInboxRow({entry}:{entry:LiteraryEntry}) {
 const {t}=useTranslation();
 const [open,setOpen]=useState(false);
 const [file,setFile]=useState<{id:string;title:string}|null>(null);
 const label=(key:string)=>t("publisher.announcement."+key);
 const name=[entry.identity.name,entry.identity.penName].filter(Boolean).join(" · ");
 return <View>
   <ListRow title={name||entry.title} subtitle={[name&&entry.title,...entry.works.map(w=>w.title)].filter(Boolean).join(" · ")}
     meta={t(entry.opened?"publisher.opened":"publisher.unopened")} onPress={()=>setOpen(!open)} />
   {open&&<View style={{gap:space.sm}}>
     {entry.identity.profile&&<Button label={t("nav.profile")} variant="link" onPress={()=>router.push(`/account/${entry.identity.profile}`)} />}
     {[entry.identity.email,entry.identity.phone].filter(Boolean).map(value=><Text key={value}>{value}</Text>)}
     {Object.entries(entry.answers).map(([key,text])=><Text key={key}>{label(key)} · {text}</Text>)}
     {entry.works.map((work,index)=><View key={index} style={{gap:space.xs}}>
       <Text style={{fontFamily:fonts.heading,fontSize:18,color:colors.ink}}>{[work.title,work.creation].filter(Boolean).join(" · ")}</Text>
       {work.files.map(f=><Button key={f.id} label={label(f.kind)} variant="secondary" onPress={()=>setFile({id:f.id,title:work.title})}/>)}
     </View>)}
   </View>}
   <Modal visible={!!file} onRequestClose={()=>setFile(null)}>{file&&<BookReader title={file.title} entryFileId={file.id} defaultMode="pages" onClose={()=>setFile(null)} />}</Modal>
 </View>;
}
