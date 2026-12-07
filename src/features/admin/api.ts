import type { PublisherKind } from "@/features/submissions/catalogue-api";
import { supabase } from "@/lib/supabase";

export type VerificationMethod = "official_email" | "direct_confirmation";

export type PublisherRequest = {
  id: string;
  name: string;
  kind: PublisherKind;
  email: string;
  emailConfirmed: boolean;
  website: string | null;
  createdAt: string;
};

type Row = Omit<PublisherRequest, "emailConfirmed" | "createdAt"> & { email_confirmed: boolean; created_at: string };

// Null when the caller is not an admin: the server refuses with 42501.
export async function publisherRequests(): Promise<PublisherRequest[] | null> {
  const { data, error } = await supabase.rpc("publisher_requests");
  if (error?.code === "42501") return null;
  if (error) throw error;
  return (data as Row[]).map(({ email_confirmed, created_at, ...row }) => ({
    ...row,
    emailConfirmed: email_confirmed,
    createdAt: created_at,
  }));
}

export async function approvePublisher(publisherId: string, method: VerificationMethod): Promise<void> {
  const { error } = await supabase.rpc("approve_publisher", { publisher_id: publisherId, method });
  if (error) throw error;
}

export async function rejectPublisher(publisherId: string): Promise<void> {
  const { error } = await supabase.rpc("reject_publisher", { publisher_id: publisherId });
  if (error) throw error;
}
