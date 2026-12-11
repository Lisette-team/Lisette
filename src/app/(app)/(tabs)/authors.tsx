import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text } from "react-native";
import { imageUrl } from "@/features/community/api";
import { publisherAuthors, type PublisherAuthor } from "@/features/library/api";
import { Avatar } from "@/ui/avatar";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, radius, space } from "@/ui/theme";

export default function Authors() {
 const {t}=useTranslation(); const [authors,setAuthors]=useState<PublisherAuthor[] | null>(null); const [error,setError]=useState(false);
 useFocusEffect(useCallback(()=>{let active=true; publisherAuthors().then(a=>{if(active){setAuthors(a);setError(false);}}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[]));
 return <Screen title={t('library.authorsTab')}>
 {error ? <ErrorText>{t('errors.network')}</ErrorText> : null}
 {authors?.length===0 ? <Text style={styles.muted}>{t('library.noAuthors')}</Text> : null}
 {authors?.map(a=><Pressable key={a.id} accessibilityRole="link" onPress={()=>router.push(`/publisher-author/${a.id}`)} style={styles.card}>{a.avatarPath ? <Image source={{uri:imageUrl(a.avatarPath)}} style={styles.avatar}/> : <Avatar id={a.id}/>}<Text style={styles.name}>{a.name}</Text></Pressable>)}
 </Screen>;
}
const styles=StyleSheet.create({card:{flexDirection:'row',alignItems:'center',gap:space.md,padding:space.md,backgroundColor:colors.surface,borderColor:colors.hairline,borderWidth:1,borderRadius:radius.card},avatar:{width:44,height:44,borderRadius:22},name:{fontFamily:fonts.heading,fontSize:20,color:colors.ink},muted:{fontFamily:fonts.ui,color:colors.inkMuted}});
