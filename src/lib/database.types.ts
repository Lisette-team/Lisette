
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "account_deletion_requests": {
                  Row: {
                    "account_id": string,"requested_at": string,"status": Database["public"]['Enums']["deletion_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"requested_at"?: string,"status"?: Database["public"]['Enums']["deletion_status"]
                  }
                  Update: {
                    "account_id"?: string,"requested_at"?: string,"status"?: Database["public"]['Enums']["deletion_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_deletion_requests_account_id_fkey"
      columns: ["account_id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"accounts": {
                  Row: {
                    "created_at": string,"id": string,"kind": Database["public"]['Enums']["account_kind"],"locale": Database["public"]['Enums']["app_locale"],"suspended_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"kind": Database["public"]['Enums']["account_kind"],"locale": Database["public"]['Enums']["app_locale"],"suspended_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["account_kind"],"locale"?: Database["public"]['Enums']["app_locale"],"suspended_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blocks": {
                  Row: {
                    "blocked_id": string,"blocker_id": string,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_id": string,"blocker_id": string,"created_at"?: string
                  }
                  Update: {
                    "blocked_id"?: string,"blocker_id"?: string,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_blocked_id_fkey"
      columns: ["blocked_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blocks_blocker_id_fkey"
      columns: ["blocker_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"call_genres": {
                  Row: {
                    "call_id": string,"genre_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "call_id": string,"genre_id": string
                  }
                  Update: {
                    "call_id"?: string,"genre_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "call_genres_call_id_fkey"
      columns: ["call_id"]
isOneToOne: false
      referencedRelation: "calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_genres_call_id_fkey"
      columns: ["call_id"]
isOneToOne: false
      referencedRelation: "open_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "call_genres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    }
                  ]
                },"calls": {
                  Row: {
                    "accepted_languages": (string)[],"cancelled_at": string | null,"closes_at": string | null,"created_at": string,"description": string | null,"id": string,"opens_at": string,"published_at": string | null,"publisher_id": string,"req_author_intro": boolean,"req_full_manuscript": boolean,"req_genre": boolean,"req_sample": boolean,"req_synopsis": boolean,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_languages": (string)[],"cancelled_at"?: string | null,"closes_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"opens_at": string,"published_at"?: string | null,"publisher_id": string,"req_author_intro"?: boolean,"req_full_manuscript"?: boolean,"req_genre"?: boolean,"req_sample"?: boolean,"req_synopsis"?: boolean,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_languages"?: (string)[],"cancelled_at"?: string | null,"closes_at"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"opens_at"?: string,"published_at"?: string | null,"publisher_id"?: string,"req_author_intro"?: boolean,"req_full_manuscript"?: boolean,"req_genre"?: boolean,"req_sample"?: boolean,"req_synopsis"?: boolean,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calls_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "account_id": string,"body": string,"content_id": string,"created_at": string,"deleted_at": string | null,"hidden_at": string | null,"id": string,"parent_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"body": string,"content_id": string,"created_at"?: string,"deleted_at"?: string | null,"hidden_at"?: string | null,"id"?: string,"parent_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"body"?: string,"content_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"hidden_at"?: string | null,"id"?: string,"parent_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    }
                  ]
                },"contents": {
                  Row: {
                    "account_id": string,"created_at": string,"deleted_at": string | null,"hidden_at": string | null,"id": string,"kind": Database["public"]['Enums']["content_kind"],"updated_at": string,"work_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"deleted_at"?: string | null,"hidden_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["content_kind"],"updated_at"?: string,"work_id"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"hidden_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["content_kind"],"updated_at"?: string,"work_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contents_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contents_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"domain_events": {
                  Row: {
                    "channels": (Database["public"]['Enums']["notification_channel"])[],"created_at": string,"event_key": string,"id": string,"kind": string,"recipient_ids": (string)[],"subject_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channels": (Database["public"]['Enums']["notification_channel"])[],"created_at"?: string,"event_key": string,"id"?: string,"kind": string,"recipient_ids": (string)[],"subject_id": string
                  }
                  Update: {
                    "channels"?: (Database["public"]['Enums']["notification_channel"])[],"created_at"?: string,"event_key"?: string,"id"?: string,"kind"?: string,"recipient_ids"?: (string)[],"subject_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"evaluations": {
                  Row: {
                    "could_improve": string | null,"created_at": string,"history_id": string | null,"id": string,"observations": string | null,"stood_out": string | null,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "could_improve"?: string | null,"created_at"?: string,"history_id"?: string | null,"id"?: string,"observations"?: string | null,"stood_out"?: string | null,"submission_id": string
                  }
                  Update: {
                    "could_improve"?: string | null,"created_at"?: string,"history_id"?: string | null,"id"?: string,"observations"?: string | null,"stood_out"?: string | null,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "evaluations_history_id_fkey"
      columns: ["history_id"]
isOneToOne: true
      referencedRelation: "submission_status_history"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evaluations_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: true
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"excerpts": {
                  Row: {
                    "audience": Database["public"]['Enums']["audience"],"content_id": string,"published_version_id": string | null,"share_kind": Database["public"]['Enums']["share_kind"],"source": Database["public"]['Enums']["excerpt_source"],"submission_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: Database["public"]['Enums']["audience"],"content_id": string,"published_version_id"?: string | null,"share_kind": Database["public"]['Enums']["share_kind"],"source": Database["public"]['Enums']["excerpt_source"],"submission_id"?: string | null
                  }
                  Update: {
                    "audience"?: Database["public"]['Enums']["audience"],"content_id"?: string,"published_version_id"?: string | null,"share_kind"?: Database["public"]['Enums']["share_kind"],"source"?: Database["public"]['Enums']["excerpt_source"],"submission_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "excerpts_content_id_fkey"
      columns: ["content_id"]
isOneToOne: true
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "excerpts_published_version_id_fkey"
      columns: ["published_version_id"]
isOneToOne: false
      referencedRelation: "text_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "excerpts_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"follows": {
                  Row: {
                    "created_at": string,"followed_id": string,"follower_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"followed_id": string,"follower_id": string
                  }
                  Update: {
                    "created_at"?: string,"followed_id"?: string,"follower_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "follows_followed_id_fkey"
      columns: ["followed_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "follows_follower_id_fkey"
      columns: ["follower_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"genres": {
                  Row: {
                    "code": string,"id": string,"name_en": string,"name_ro": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: string,"name_en": string,"name_ro": string
                  }
                  Update: {
                    "code"?: string,"id"?: string,"name_en"?: string,"name_ro"?: string
                  }
                  Relationships: [
                    
                  ]
                },"library_entries": {
                  Row: {
                    "added_at": string,"is_inspiration": boolean,"is_public": boolean,"shelf": Database["public"]['Enums']["shelf"],"updated_at": string,"user_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"is_inspiration"?: boolean,"is_public"?: boolean,"shelf"?: Database["public"]['Enums']["shelf"],"updated_at"?: string,"user_id": string,"work_id": string
                  }
                  Update: {
                    "added_at"?: string,"is_inspiration"?: boolean,"is_public"?: boolean,"shelf"?: Database["public"]['Enums']["shelf"],"updated_at"?: string,"user_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_entries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_entries_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"manuscript_versions": {
                  Row: {
                    "byte_size": number,"id": string,"label": string | null,"page_count": number,"sha256": string,"storage_path": string,"uploaded_at": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size": number,"id"?: string,"label"?: string | null,"page_count": number,"sha256": string,"storage_path": string,"uploaded_at"?: string,"work_id": string
                  }
                  Update: {
                    "byte_size"?: number,"id"?: string,"label"?: string | null,"page_count"?: number,"sha256"?: string,"storage_path"?: string,"uploaded_at"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "manuscript_versions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"post_images": {
                  Row: {
                    "content_id": string,"id": string,"position": number,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_id": string,"id"?: string,"position": number,"storage_path": string
                  }
                  Update: {
                    "content_id"?: string,"id"?: string,"position"?: number,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_images_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["content_id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "body": string | null,"content_id": string,"reshare_of": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"content_id": string,"reshare_of"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"content_id"?: string,"reshare_of"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_content_id_fkey"
      columns: ["content_id"]
isOneToOne: true
      referencedRelation: "contents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_reshare_of_fkey"
      columns: ["reshare_of"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    }
                  ]
                },"private_contacts": {
                  Row: {
                    "contact_email": string,"phone": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_email": string,"phone"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "contact_email"?: string,"phone"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "private_contacts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "author_activated_at": string | null,"author_enabled": boolean,"avatar_path": string | null,"bio": string | null,"display_name": string,"id": string,"links": NonNullable<Json>,"pen_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_activated_at"?: string | null,"author_enabled"?: boolean,"avatar_path"?: string | null,"bio"?: string | null,"display_name": string,"id": string,"links"?: NonNullable<Json>,"pen_name"?: string | null
                  }
                  Update: {
                    "author_activated_at"?: string | null,"author_enabled"?: boolean,"avatar_path"?: string | null,"bio"?: string | null,"display_name"?: string,"id"?: string,"links"?: NonNullable<Json>,"pen_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"publisher_genres": {
                  Row: {
                    "genre_id": string,"publisher_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "genre_id": string,"publisher_id": string
                  }
                  Update: {
                    "genre_id"?: string,"publisher_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "publisher_genres_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publisher_genres_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publisher_genres_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                },"publishers": {
                  Row: {
                    "approval_status": Database["public"]['Enums']["approval_status"],"created_at": string,"id": string,"intro": string | null,"kind": Database["public"]['Enums']["publisher_kind"],"logo_path": string | null,"name": string,"resubmission_allowed": boolean,"reviewed_at": string | null,"reviewed_by": string | null,"sharing_policy": Database["public"]['Enums']["sharing_policy"],"verification_method": Database["public"]['Enums']["verification_method"] | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_status"?: Database["public"]['Enums']["approval_status"],"created_at"?: string,"id": string,"intro"?: string | null,"kind": Database["public"]['Enums']["publisher_kind"],"logo_path"?: string | null,"name": string,"resubmission_allowed"?: boolean,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sharing_policy"?: Database["public"]['Enums']["sharing_policy"],"verification_method"?: Database["public"]['Enums']["verification_method"] | null,"website"?: string | null
                  }
                  Update: {
                    "approval_status"?: Database["public"]['Enums']["approval_status"],"created_at"?: string,"id"?: string,"intro"?: string | null,"kind"?: Database["public"]['Enums']["publisher_kind"],"logo_path"?: string | null,"name"?: string,"resubmission_allowed"?: boolean,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sharing_policy"?: Database["public"]['Enums']["sharing_policy"],"verification_method"?: Database["public"]['Enums']["verification_method"] | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publishers_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publishers_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["user_id"]
    }
                  ]
                },"ratings": {
                  Row: {
                    "updated_at": string,"user_id": string,"value": number,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "updated_at"?: string,"user_id": string,"value": number,"work_id": string
                  }
                  Update: {
                    "updated_at"?: string,"user_id"?: string,"value"?: number,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ratings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ratings_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"reactions": {
                  Row: {
                    "account_id": string,"content_id": string,"created_at": string,"kind": Database["public"]['Enums']["reaction_kind"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"content_id": string,"created_at"?: string,"kind": Database["public"]['Enums']["reaction_kind"],"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"content_id"?: string,"created_at"?: string,"kind"?: Database["public"]['Enums']["reaction_kind"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_content_id_fkey"
      columns: ["content_id"]
isOneToOne: false
      referencedRelation: "contents"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "body": string,"created_at": string,"hidden_at": string | null,"id": string,"updated_at": string,"user_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"updated_at"?: string,"user_id": string,"work_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"updated_at"?: string,"user_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"share_private": {
                  Row: {
                    "pages_path": string | null,"source_text": string | null,"text_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "pages_path"?: string | null,"source_text"?: string | null,"text_version_id": string
                  }
                  Update: {
                    "pages_path"?: string | null,"source_text"?: string | null,"text_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "share_private_text_version_id_fkey"
      columns: ["text_version_id"]
isOneToOne: true
      referencedRelation: "text_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"sharing_decisions": {
                  Row: {
                    "decided_at": string | null,"decision": Database["public"]['Enums']["decision"],"publisher_id": string,"request_id": string,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string | null,"decision"?: Database["public"]['Enums']["decision"],"publisher_id": string,"request_id": string,"submission_id": string
                  }
                  Update: {
                    "decided_at"?: string | null,"decision"?: Database["public"]['Enums']["decision"],"publisher_id"?: string,"request_id"?: string,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sharing_decisions_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sharing_decisions_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sharing_decisions_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "sharing_requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sharing_decisions_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"sharing_requests": {
                  Row: {
                    "author_decided_at": string | null,"author_decision": Database["public"]['Enums']["decision"] | null,"beta_share_id": string | null,"created_at": string,"id": string,"kind": Database["public"]['Enums']["share_kind"],"requested_by": string,"text_version_id": string | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_decided_at"?: string | null,"author_decision"?: Database["public"]['Enums']["decision"] | null,"beta_share_id"?: string | null,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["share_kind"],"requested_by": string,"text_version_id"?: string | null,"work_id": string
                  }
                  Update: {
                    "author_decided_at"?: string | null,"author_decision"?: Database["public"]['Enums']["decision"] | null,"beta_share_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["share_kind"],"requested_by"?: string,"text_version_id"?: string | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sharing_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sharing_requests_text_version_id_fkey"
      columns: ["text_version_id"]
isOneToOne: true
      referencedRelation: "text_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sharing_requests_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_inbox": {
                  Row: {
                    "opened_at": string | null,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "opened_at"?: string | null,"submission_id": string
                  }
                  Update: {
                    "opened_at"?: string | null,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_inbox_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: true
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_materials": {
                  Row: {
                    "body": string | null,"id": string,"kind": Database["public"]['Enums']["material_kind"],"storage_path": string | null,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["material_kind"],"storage_path"?: string | null,"submission_id": string
                  }
                  Update: {
                    "body"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["material_kind"],"storage_path"?: string | null,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_materials_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_status_history": {
                  Row: {
                    "changed_at": string,"changed_by": string,"from_status": Database["public"]['Enums']["submission_status"] | null,"id": string,"note": string | null,"submission_id": string,"to_status": Database["public"]['Enums']["submission_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by": string,"from_status"?: Database["public"]['Enums']["submission_status"] | null,"id"?: string,"note"?: string | null,"submission_id": string,"to_status": Database["public"]['Enums']["submission_status"]
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string,"from_status"?: Database["public"]['Enums']["submission_status"] | null,"id"?: string,"note"?: string | null,"submission_id"?: string,"to_status"?: Database["public"]['Enums']["submission_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submission_status_history_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "accepted_policy": NonNullable<Json>,"author_id": string,"call_id": string,"contact_consent_at": string,"contact_email": string,"contact_phone": string,"genre_id": string | null,"id": string,"idempotency_key": string,"publisher_id": string,"rights_declared_at": string,"status": Database["public"]['Enums']["submission_status"],"status_changed_at": string,"submitted_at": string,"version_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_policy": NonNullable<Json>,"author_id": string,"call_id": string,"contact_consent_at": string,"contact_email": string,"contact_phone": string,"genre_id"?: string | null,"id"?: string,"idempotency_key": string,"publisher_id": string,"rights_declared_at": string,"status"?: Database["public"]['Enums']["submission_status"],"status_changed_at"?: string,"submitted_at"?: string,"version_id": string,"work_id": string
                  }
                  Update: {
                    "accepted_policy"?: NonNullable<Json>,"author_id"?: string,"call_id"?: string,"contact_consent_at"?: string,"contact_email"?: string,"contact_phone"?: string,"genre_id"?: string | null,"id"?: string,"idempotency_key"?: string,"publisher_id"?: string,"rights_declared_at"?: string,"status"?: Database["public"]['Enums']["submission_status"],"status_changed_at"?: string,"submitted_at"?: string,"version_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_call_id_fkey"
      columns: ["call_id"]
isOneToOne: false
      referencedRelation: "calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_call_id_fkey"
      columns: ["call_id"]
isOneToOne: false
      referencedRelation: "open_calls"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_version_id_fkey"
      columns: ["version_id"]
isOneToOne: false
      referencedRelation: "manuscript_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"text_versions": {
                  Row: {
                    "body": string,"created_at": string,"excerpt_id": string,"id": string,"image_path": string | null,"manuscript_version_id": string | null,"page_end": number | null,"page_start": number | null,"provenance_score": number | null,"sha256": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"excerpt_id": string,"id"?: string,"image_path"?: string | null,"manuscript_version_id"?: string | null,"page_end"?: number | null,"page_start"?: number | null,"provenance_score"?: number | null,"sha256": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"excerpt_id"?: string,"id"?: string,"image_path"?: string | null,"manuscript_version_id"?: string | null,"page_end"?: number | null,"page_start"?: number | null,"provenance_score"?: number | null,"sha256"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "text_versions_excerpt_id_fkey"
      columns: ["excerpt_id"]
isOneToOne: false
      referencedRelation: "excerpts"
      referencedColumns: ["content_id"]
    },{
      foreignKeyName: "text_versions_manuscript_version_id_fkey"
      columns: ["manuscript_version_id"]
isOneToOne: false
      referencedRelation: "manuscript_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"work_authors": {
                  Row: {
                    "author_id": string,"status": Database["public"]['Enums']["link_status"],"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"status"?: Database["public"]['Enums']["link_status"],"work_id": string
                  }
                  Update: {
                    "author_id"?: string,"status"?: Database["public"]['Enums']["link_status"],"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_authors_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_authors_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_preferences": {
                  Row: {
                    "is_starred": boolean,"main_version_id": string | null,"updated_at": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "is_starred"?: boolean,"main_version_id"?: string | null,"updated_at"?: string,"work_id": string
                  }
                  Update: {
                    "is_starred"?: boolean,"main_version_id"?: string | null,"updated_at"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_preferences_main_version_id_fkey"
      columns: ["main_version_id"]
isOneToOne: false
      referencedRelation: "manuscript_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_preferences_work_id_fkey"
      columns: ["work_id"]
isOneToOne: true
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_publishers": {
                  Row: {
                    "publisher_id": string,"status": Database["public"]['Enums']["link_status"],"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "publisher_id": string,"status"?: Database["public"]['Enums']["link_status"],"work_id": string
                  }
                  Update: {
                    "publisher_id"?: string,"status"?: Database["public"]['Enums']["link_status"],"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_publishers_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_publishers_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_publishers_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"works": {
                  Row: {
                    "author_names": (string)[],"cover_path": string | null,"cover_title_color": number | null,"created_at": string,"description": string | null,"external_id": string | null,"genre_id": string | null,"id": string,"is_published": boolean,"isbn": string | null,"language": string | null,"owner_id": string | null,"publisher_name": string | null,"source": Database["public"]['Enums']["work_source"],"title": string,"updated_at": string,"visibility": Database["public"]['Enums']["work_visibility"],"work_card": Json | null
                  }
                  ComputedFields: "work_card"
                  Insert: {
                    "author_names"?: (string)[],"cover_path"?: string | null,"cover_title_color"?: number | null,"created_at"?: string,"description"?: string | null,"external_id"?: string | null,"genre_id"?: string | null,"id"?: string,"is_published"?: boolean,"isbn"?: string | null,"language"?: string | null,"owner_id"?: string | null,"publisher_name"?: string | null,"source": Database["public"]['Enums']["work_source"],"title": string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["work_visibility"]
                  }
                  Update: {
                    "author_names"?: (string)[],"cover_path"?: string | null,"cover_title_color"?: number | null,"created_at"?: string,"description"?: string | null,"external_id"?: string | null,"genre_id"?: string | null,"id"?: string,"is_published"?: boolean,"isbn"?: string | null,"language"?: string | null,"owner_id"?: string | null,"publisher_name"?: string | null,"source"?: Database["public"]['Enums']["work_source"],"title"?: string,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["work_visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "works_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "genres"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "catalogue_publishers": {
                  Row: {
                    "genre_ids": (string)[] | null,"id": string | null,"intro": string | null,"kind": Database["public"]['Enums']["publisher_kind"] | null,"languages": (string)[] | null,"logo_path": string | null,"name": string | null,"open_call_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "genre_ids"?: never,"id"?: string | null,"intro"?: string | null,"kind"?: Database["public"]['Enums']["publisher_kind"] | null,"languages"?: never,"logo_path"?: string | null,"name"?: string | null,"open_call_count"?: never
                         }
                        Update: {
                           "genre_ids"?: never,"id"?: string | null,"intro"?: string | null,"kind"?: Database["public"]['Enums']["publisher_kind"] | null,"languages"?: never,"logo_path"?: string | null,"name"?: string | null,"open_call_count"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "publishers_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"open_calls": {
                  Row: {
                    "accepted_languages": (string)[] | null,"closes_at": string | null,"description": string | null,"genre_ids": (string)[] | null,"id": string | null,"opens_at": string | null,"publisher_id": string | null,"publisher_kind": Database["public"]['Enums']["publisher_kind"] | null,"publisher_name": string | null,"req_author_intro": boolean | null,"req_full_manuscript": boolean | null,"req_genre": boolean | null,"req_sample": boolean | null,"req_synopsis": boolean | null,"sharing_policy": Database["public"]['Enums']["sharing_policy"] | null,"title": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "calls_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "catalogue_publishers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_publisher_id_fkey"
      columns: ["publisher_id"]
isOneToOne: false
      referencedRelation: "publishers"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "account_name":
{ Args: { "account_id": string }; Returns: string
                           },
"activate_author":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"add_comment":
{ Args: { "body": string,"content_id": string,"parent_id": string }; Returns: string
                           },
"approve_publisher":
{ Args: { "method": Database["public"]['Enums']["verification_method"],"publisher_id": string }; Returns: undefined
                           },
"attach_isbn":
{ Args: { "isbn": string,"work_id": string }; Returns: boolean
                           },
"author_decide_quote":
{ Args: { "approved": boolean,"request_id": string }; Returns: undefined
                           },
"author_submission_opened":
{ Args: Record<PropertyKey, never>; Returns: {
              "opened": boolean,"submission_id": string
            }[]
                           },
"cache_isbn_work":
{ Args: { "author_names": (string)[],"external_id": string,"isbn": string,"publisher_name": string,"title": string }; Returns: Json
                           },
"call_is_open":
{ Args: { "at"?: string,"c": Omit<Database["public"]['Tables']["calls"]['Row'], Database["public"]['Tables']["calls"]['ComputedFields']> }; Returns: boolean
                           },
"can_read_shared_pages":
{ Args: { "version_id": string }; Returns: boolean
                           },
"can_receive_submissions":
{ Args: { "publisher_id": string }; Returns: boolean
                           },
"can_review_work":
{ Args: { "work_id": string }; Returns: boolean
                           },
"can_view_content":
{ Args: { "content_id": string }; Returns: boolean
                           },
"can_view_sharing_decision":
{ Args: { "pid": string,"rid": string }; Returns: boolean
                           },
"can_view_sharing_request":
{ Args: { "rid": string }; Returns: boolean
                           },
"cancel_call":
{ Args: { "call_id": string }; Returns: undefined
                           },
"clean_isbn":
{ Args: { "isbn": string }; Returns: string
                           },
"create_catalogue_work":
{ Args: { "authors": (string)[],"title": string }; Returns: string
                           },
"create_excerpt":
{ Args: { "audience": Database["public"]['Enums']["audience"],"body": string,"share_kind": Database["public"]['Enums']["share_kind"],"source": Database["public"]['Enums']["excerpt_source"],"submission_id": string,"work_id": string }; Returns: string
                           },
"create_post":
{ Args: { "body"?: string,"image_paths"?: (string)[],"reshare_of"?: string,"work_id"?: string }; Returns: string
                           },
"create_processed_share":
{ Args: { "actor": string,"audience": Database["public"]['Enums']["audience"],"body": string,"image_path"?: string,"manuscript_version_id": string,"page_end": number,"page_start": number,"pages_path": string,"provenance_score": number,"share_kind": Database["public"]['Enums']["share_kind"],"source": Database["public"]['Enums']["excerpt_source"],"source_text": string,"submission_id": string,"work_id": string }; Returns: string
                           },
"create_work":
{ Args: { "description"?: string,"genre_id"?: string,"language"?: string,"title": string }; Returns: string
                           },
"decide_sharing":
{ Args: { "approved": boolean,"request_id": string,"submission_id": string }; Returns: undefined
                           },
"delete_comment":
{ Args: { "comment_id": string }; Returns: undefined
                           },
"delete_manuscript":
{ Args: { "work_id": string }; Returns: (string)[]
                           },
"delete_manuscript_version":
{ Args: { "version_id": string }; Returns: string
                           },
"delete_post":
{ Args: { "content_id": string }; Returns: undefined
                           },
"delete_review":
{ Args: { "work_id": string }; Returns: undefined
                           },
"edit_comment":
{ Args: { "body": string,"comment_id": string }; Returns: undefined
                           },
"edit_post":
{ Args: { "body": string,"content_id": string }; Returns: undefined
                           },
"enqueue_event":
{ Args: { "channels": (Database["public"]['Enums']["notification_channel"])[],"event_key": string,"kind": string,"recipient_ids": (string)[],"subject_id": string }; Returns: undefined
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"feed_page":
{ Args: { "before_at"?: string,"before_id"?: string,"page_size"?: number }; Returns: Json[]
                           },
"find_similar_works":
{ Args: { "author"?: string,"title": string }; Returns: Json[]
                           },
"followed_library":
{ Args: { "page_size"?: number }; Returns: Json[]
                           },
"get_comments":
{ Args: { "content_id": string }; Returns: Json[]
                           },
"get_post":
{ Args: { "content_id": string }; Returns: Json
                           },
"get_session_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_work_connections":
{ Args: { "work_id": string }; Returns: Json
                           },
"is_blocked":
{ Args: { "a": string,"b": string }; Returns: boolean
                           },
"is_blocked_with":
{ Args: { "other": string }; Returns: boolean
                           },
"is_valid_isbn13":
{ Args: { "isbn": string }; Returns: boolean
                           },
"lock_own_call":
{ Args: { "call_id": string }; Returns: {
              "accepted_languages": (string)[],
"cancelled_at": string | null,
"closes_at": string | null,
"created_at": string,
"description": string | null,
"id": string,
"opens_at": string,
"published_at": string | null,
"publisher_id": string,
"req_author_intro": boolean,
"req_full_manuscript": boolean,
"req_genre": boolean,
"req_sample": boolean,
"req_synopsis": boolean,
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "calls"
        isOneToOne: true
        isSetofReturn: false
      } },
"lookup_isbn":
{ Args: { "isbn": string }; Returns: Json
                           },
"my_submissions":
{ Args: Record<PropertyKey, never>; Returns: {
              "call_title": string,"id": string,"publisher_kind": Database["public"]['Enums']["publisher_kind"],"publisher_name": string,"status": Database["public"]['Enums']["submission_status"],"status_changed_at": string,"submitted_at": string,"version_id": string,"version_label": string,"work_title": string
            }[]
                           },
"names_to_text":
{ Args: { "names": (string)[] }; Returns: string
                           },
"plain_text":
{ Args: { "html": string }; Returns: string
                           },
"post_card":
{ Args: { "content_id": string,"with_source"?: boolean }; Returns: Json
                           },
"publish_call":
{ Args: { "call_id": string }; Returns: undefined
                           },
"publish_excerpt":
{ Args: { "text_version_id": string }; Returns: undefined
                           },
"publisher_authors":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"record_manuscript_version":
{ Args: { "byte_size": number,"label": string,"page_count": number,"sha256": string,"storage_path": string,"uploader": string,"work_id": string }; Returns: {
              "byte_size": number,
"id": string,
"label": string | null,
"page_count": number,
"sha256": string,
"storage_path": string,
"uploaded_at": string,
"work_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "manuscript_versions"
        isOneToOne: true
        isSetofReturn: false
      } },
"reject_publisher":
{ Args: { "publisher_id": string }; Returns: undefined
                           },
"remove_book":
{ Args: { "work_id": string }; Returns: undefined
                           },
"rename_work":
{ Args: { "title": string,"work_id": string }; Returns: undefined
                           },
"request_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"request_sharing":
{ Args: { "text_version_id": string }; Returns: string
                           },
"revise_excerpt":
{ Args: { "body": string,"excerpt_id": string,"image_path"?: string }; Returns: string
                           },
"save_book":
{ Args: { "shelf": Database["public"]['Enums']["shelf"],"work_id": string }; Returns: undefined
                           },
"save_call":
{ Args: { "accepted_languages": (string)[],"call_id": string,"closes_at": string,"description": string,"genre_ids": (string)[],"opens_at": string,"req_author_intro": boolean,"req_full_manuscript": boolean,"req_genre": boolean,"req_sample": boolean,"req_synopsis": boolean,"title": string }; Returns: string
                           },
"save_submission_evaluation":
{ Args: { "evaluation": Json,"submission_id": string }; Returns: undefined
                           },
"set_block":
{ Args: { "blocked": boolean,"target_id": string }; Returns: undefined
                           },
"set_entry_public":
{ Args: { "public": boolean,"work_id": string }; Returns: undefined
                           },
"set_follow":
{ Args: { "following": boolean,"target_id": string }; Returns: undefined
                           },
"set_inspiration":
{ Args: { "is_on": boolean,"work_id": string }; Returns: undefined
                           },
"set_locale":
{ Args: { "locale": Database["public"]['Enums']["app_locale"] }; Returns: undefined
                           },
"set_main_version":
{ Args: { "version_id": string,"work_id": string }; Returns: undefined
                           },
"set_rating":
{ Args: { "value": number,"work_id": string }; Returns: undefined
                           },
"set_reaction":
{ Args: { "content_id": string,"kind": Database["public"]['Enums']["reaction_kind"] }; Returns: undefined
                           },
"set_work_cover":
{ Args: { "path": string,"title_color"?: number,"work_id": string }; Returns: undefined
                           },
"set_work_starred":
{ Args: { "starred": boolean,"work_id": string }; Returns: undefined
                           },
"set_work_visibility":
{ Args: { "visibility": Database["public"]['Enums']["work_visibility"],"work_id": string }; Returns: undefined
                           },
"sharing_workspace":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"submission_block_reason":
{ Args: { "at": string,"author": string,"c": Omit<Database["public"]['Tables']["calls"]['Row'], Database["public"]['Tables']["calls"]['ComputedFields']>,"work_id": string }; Returns: string
                           },
"submission_detail":
{ Args: { "submission_id": string }; Returns: Json
                           },
"submission_eligibility":
{ Args: { "call_ids": (string)[],"version_id": string }; Returns: {
              "call_id": string,"reason": string,"submission_id": string
            }[]
                           },
"submit_manuscript":
{ Args: { "call_id": string,"contact_consent": boolean,"genre_id": string,"idempotency_key": string,"materials": Json,"rights_declared": boolean,"version_id": string }; Returns: string
                           },
"transition_submission":
{ Args: { "evaluation"?: Json,"submission_id": string,"target": Database["public"]['Enums']["submission_status"] }; Returns: undefined
                           },
"update_work_page":
{ Args: { "description": string,"work_id": string }; Returns: undefined
                           },
"upsert_review":
{ Args: { "body": string,"work_id": string }; Returns: string
                           },
"valid_links":
{ Args: { "links": Json }; Returns: boolean
                           },
"withdraw_submission":
{ Args: { "submission_id": string }; Returns: undefined
                           },
"work_card":
{ Args: { "w": Omit<Database["public"]['Tables']["works"]['Row'], Database["public"]['Tables']["works"]['ComputedFields']> }; Returns: Json
                           },
"work_reviews":
{ Args: { "work_id": string }; Returns: Json
                           }
          }
          Enums: {
            "account_kind": "person"|"publisher","app_locale": "ro"|"en","approval_status": "pending"|"approved"|"rejected"|"suspended","audience": "public"|"followers","content_kind": "post"|"excerpt","decision": "pending"|"approved"|"refused","deletion_status": "requested"|"in_review"|"completed","excerpt_source": "own_work"|"own_book"|"received_manuscript","link_status": "pending"|"confirmed"|"declined","material_kind": "synopsis"|"sample"|"author_intro","notification_channel": "in_app"|"email","publisher_kind": "publishing_house"|"literary_magazine"|"independent_editor","reaction_kind": "love"|"okay"|"dislike","share_kind": "synopsis"|"excerpt"|"beta_pages","sharing_policy": "author_controlled"|"synopsis_approval"|"synopsis_and_excerpt_approval","shelf": "to_read"|"reading"|"read","submission_status": "submitted"|"in_review"|"on_hold"|"selected"|"rejected"|"withdrawn","verification_method": "official_email"|"direct_confirmation","work_source": "author"|"isbn_lookup"|"manual","work_visibility": "private"|"public"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "account_kind": ["person", "publisher"],"app_locale": ["ro", "en"],"approval_status": ["pending", "approved", "rejected", "suspended"],"audience": ["public", "followers"],"content_kind": ["post", "excerpt"],"decision": ["pending", "approved", "refused"],"deletion_status": ["requested", "in_review", "completed"],"excerpt_source": ["own_work", "own_book", "received_manuscript"],"link_status": ["pending", "confirmed", "declined"],"material_kind": ["synopsis", "sample", "author_intro"],"notification_channel": ["in_app", "email"],"publisher_kind": ["publishing_house", "literary_magazine", "independent_editor"],"reaction_kind": ["love", "okay", "dislike"],"share_kind": ["synopsis", "excerpt", "beta_pages"],"sharing_policy": ["author_controlled", "synopsis_approval", "synopsis_and_excerpt_approval"],"shelf": ["to_read", "reading", "read"],"submission_status": ["submitted", "in_review", "on_hold", "selected", "rejected", "withdrawn"],"verification_method": ["official_email", "direct_confirmation"],"work_source": ["author", "isbn_lookup", "manual"],"work_visibility": ["private", "public"]
          }
        }
} as const
