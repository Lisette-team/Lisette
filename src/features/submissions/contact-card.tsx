import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { colors, fonts, radius, space } from "@/ui/theme";

import { isEmail, normalizePhone } from "./contact";

type Contact = { contact_email: string; phone: string | null };
type Field = "email" | "phone";

// The author's email and phone as two rows, each with its icon and a pencil to change it. A missing phone opens
// at once for typing: a submission cannot go without one.
export function ContactCard({ contact, onSave }: { contact: Contact; onSave: (patch: { contact_email?: string; phone?: string }) => Promise<void> }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Field | null>(contact.phone ? null : "phone");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function open(field: Field) {
    setDraft(field === "email" ? contact.contact_email : (contact.phone ?? ""));
    setError(null);
    setEditing(field);
  }
  async function save() {
    if (!editing) return;
    const value = editing === "email" ? (isEmail(draft) ? draft.trim() : null) : normalizePhone(draft);
    if (!value) return setError(t(editing === "email" ? "submit.emailInvalid" : "submit.phoneInvalid"));
    setBusy(true);
    try {
      await onSave(editing === "email" ? { contact_email: value } : { phone: value });
      setEditing(null);
      setError(null);
    } catch {
      setError(t("submit.contactSaveFailed"));
    } finally {
      setBusy(false);
    }
  }

  const row = (field: Field, value: string | null) => (
    <View style={styles.row}>
      <View testID={`contact-${field === "email" ? "mail" : "phone"}-icon`}>
        <Icon name={field === "email" ? "mail" : "phone"} color={colors.burgundy} size={22} />
      </View>
      {editing === field ? (
        <>
          <TextInput
            accessibilityLabel={field === "email" ? t("auth.email") : t("submit.phoneLabel")}
            value={draft}
            onChangeText={setDraft}
            autoFocus
            editable={!busy}
            autoCapitalize="none"
            keyboardType={field === "email" ? "email-address" : "phone-pad"}
            autoComplete={field === "email" ? "email" : "tel"}
            onSubmitEditing={() => void save()}
            style={styles.input}
          />
          <IconButton icon="check" label={t(field === "email" ? "submit.saveEmail" : "submit.savePhone")} onPress={() => void save()} />
          {value ? <IconButton icon="x" label={t("common.cancel")} onPress={() => setEditing(null)} /> : null}
        </>
      ) : (
        <>
          <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>{value ?? t("submit.phoneAdd")}</Text>
          <IconButton icon="edit" label={t(field === "email" ? "submit.editEmail" : "submit.editPhone")} onPress={() => open(field)} />
        </>
      )}
    </View>
  );

  return (
    <View style={styles.panel}>
      {row("email", contact.contact_email)}
      {row("phone", contact.phone)}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.md, borderRadius: radius.field, backgroundColor: colors.field },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 },
  value: { flex: 1, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  placeholder: { color: colors.inkMuted },
  input: { flex: 1, minHeight: 44, borderBottomWidth: 1.5, borderBottomColor: colors.burgundy, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  error: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.burgundy, paddingBottom: space.xs },
});
