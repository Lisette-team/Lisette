import { FunctionsHttpError } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

import type { PageRange } from "./pages";

export type InviteStatus = "invited" | "accepted" | "declined" | "revoked";
export type Decision = "pending" | "approved" | "refused";

export type BetaWorkspace = {
  versions: { id: string; label: string | null; pages: number; uploadedAt: string }[];
  // Publications whose accepted policy requires approving page selections (as in S-30).
  restrictions: { publisher: string; status: string }[];
  candidates: { id: string; name: string }[];
  shares: {
    id: string;
    versionId: string;
    versionLabel: string | null;
    pageRanges: PageRange[];
    createdAt: string;
    active: boolean;
    approvals: { publisher: string; decision: Decision; status: string }[];
    readers: { id: string; name: string; status: InviteStatus }[];
  }[];
};

export type BetaInvitation = { shareId: string; title: string; authorId: string; author: string; pageRanges: PageRange[]; status: InviteStatus; invitedAt: string };

export type BetaApproval = { requestId: string; shareId: string; submissionId: string; workId: string; title: string; author: string; versionLabel: string | null; pageRanges: PageRange[]; decision: Decision; status: string; ready: boolean };

// The server's reason for refusing a new share, or "unknown".
export type CreateError = "invalid_pages" | "invalid_version" | "invalid_readers" | "invalid_pdf" | "unknown";

export async function betaWorkspace(workId: string): Promise<BetaWorkspace> {
  const { data, error } = await supabase.rpc("beta_workspace", { work_id: workId });
  if (error) throw error;
  return data as BetaWorkspace;
}

// Goes through the gateway: it makes the PDF with only these pages before anyone is invited.
export async function createBetaShare(input: { workId: string; versionId: string; pageRanges: PageRange[]; readerIds: string[] }): Promise<string> {
  const { data, error } = await supabase.functions.invoke("manuscript-file", { body: { purpose: "create_beta_share", ...input } });
  if (error) {
    let reason: CreateError = "unknown";
    if (error instanceof FunctionsHttpError) {
      const body = await (error.context as Response).json().catch(() => null);
      if (["invalid_pages", "invalid_version", "invalid_readers", "invalid_pdf"].includes(body?.error)) reason = body.error;
    }
    throw new Error(reason);
  }
  return (data as { id: string }).id;
}

export async function revokeBetaShare(shareId: string, readerId: string | null): Promise<void> {
  const { error } = await supabase.rpc("revoke_beta_share", { share_id: shareId, reader_id: readerId });
  if (error) throw error;
}

export async function betaInvitations(): Promise<BetaInvitation[]> {
  const { data, error } = await supabase.rpc("beta_invitations");
  if (error) throw error;
  return (data ?? []) as BetaInvitation[];
}

export async function respondBetaInvite(shareId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc("respond_beta_invite", { share_id: shareId, accept });
  if (error) throw error;
}

export async function betaApprovals(): Promise<BetaApproval[]> {
  const { data, error } = await supabase.rpc("beta_approval_requests");
  if (error) throw error;
  return (data ?? []) as BetaApproval[];
}

export async function decideBetaApproval(requestId: string, submissionId: string, approved: boolean): Promise<void> {
  const { error } = await supabase.rpc("decide_sharing", { request_id: requestId, submission_id: submissionId, approved });
  if (error) throw error;
}
