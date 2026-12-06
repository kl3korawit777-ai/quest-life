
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
            "active_timers": {
                  Row: {
                    "quest_id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "quest_id": string,"started_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "quest_id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "active_timers_quest_fk"
      columns: ["user_id","quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"board_items": {
                  Row: {
                    "color": string,"created_at": string,"id": string,"kind": string,"rotation": number,"sticker_key": string | null,"text": string | null,"updated_at": string,"user_id": string,"x_pct": number,"y_pct": number,"z": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"created_at"?: string,"id"?: string,"kind": string,"rotation"?: number,"sticker_key"?: string | null,"text"?: string | null,"updated_at"?: string,"user_id"?: string,"x_pct": number,"y_pct": number,"z"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"rotation"?: number,"sticker_key"?: string | null,"text"?: string | null,"updated_at"?: string,"user_id"?: string,"x_pct"?: number,"y_pct"?: number,"z"?: number
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "archived_at": string | null,"color": string,"created_at": string,"id": string,"name": string,"sort_order": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color": string,"created_at"?: string,"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"goals": {
                  Row: {
                    "bonus_coins": number,"created_at": string,"done_at": string | null,"due_date": string | null,"horizon": string,"id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bonus_coins"?: number,"created_at"?: string,"done_at"?: string | null,"due_date"?: string | null,"horizon": string,"id"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "bonus_coins"?: number,"created_at"?: string,"done_at"?: string | null,"due_date"?: string | null,"horizon"?: string,"id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ledger": {
                  Row: {
                    "client_request_id": string | null,"coins_delta": number,"created_at": string,"effective_date": string,"id": string,"reason": string,"ref_id": string | null,"ref_key": string | null,"ref_type": string | null,"reverses_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_request_id"?: string | null,"coins_delta": number,"created_at"?: string,"effective_date": string,"id"?: string,"reason": string,"ref_id"?: string | null,"ref_key"?: string | null,"ref_type"?: string | null,"reverses_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "client_request_id"?: string | null,"coins_delta"?: number,"created_at"?: string,"effective_date"?: string,"id"?: string,"reason"?: string,"ref_id"?: string | null,"ref_key"?: string | null,"ref_type"?: string | null,"reverses_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_reverses_fk"
      columns: ["user_id","reverses_id"]
isOneToOne: false
      referencedRelation: "ledger"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"settings": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"settings"?: NonNullable<Json>,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"settings"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quest_completions": {
                  Row: {
                    "completed_at": string,"completed_on": string,"id": string,"period_key": string,"quest_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"completed_on": string,"id"?: string,"period_key": string,"quest_id": string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string,"completed_on"?: string,"id"?: string,"period_key"?: string,"quest_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_completions_quest_fk"
      columns: ["user_id","quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"quest_logs": {
                  Row: {
                    "client_request_id": string | null,"created_at": string,"ended_at": string | null,"id": string,"log_date": string,"note": string | null,"quest_id": string,"source": string,"started_at": string | null,"user_id": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_request_id"?: string | null,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"log_date": string,"note"?: string | null,"quest_id": string,"source": string,"started_at"?: string | null,"user_id"?: string,"value": number
                  }
                  Update: {
                    "client_request_id"?: string | null,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"log_date"?: string,"note"?: string | null,"quest_id"?: string,"source"?: string,"started_at"?: string | null,"user_id"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_logs_quest_fk"
      columns: ["user_id","quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"quests": {
                  Row: {
                    "active": boolean,"archived_at": string | null,"category_id": string | null,"coins": number,"created_at": string,"end_date": string | null,"goal_type": string,"goal_value": number,"id": string,"schedule": NonNullable<Json>,"sort_order": number,"start_date": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"archived_at"?: string | null,"category_id"?: string | null,"coins": number,"created_at"?: string,"end_date"?: string | null,"goal_type": string,"goal_value": number,"id"?: string,"schedule": NonNullable<Json>,"sort_order"?: number,"start_date"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"archived_at"?: string | null,"category_id"?: string | null,"coins"?: number,"created_at"?: string,"end_date"?: string | null,"goal_type"?: string,"goal_value"?: number,"id"?: string,"schedule"?: NonNullable<Json>,"sort_order"?: number,"start_date"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quests_category_fk"
      columns: ["user_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"redemptions": {
                  Row: {
                    "cost": number,"created_at": string,"id": string,"ledger_id": string,"reward_id": string,"reward_title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost": number,"created_at"?: string,"id"?: string,"ledger_id": string,"reward_id": string,"reward_title": string,"user_id"?: string
                  }
                  Update: {
                    "cost"?: number,"created_at"?: string,"id"?: string,"ledger_id"?: string,"reward_id"?: string,"reward_title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "redemptions_ledger_fk"
      columns: ["user_id","ledger_id"]
isOneToOne: false
      referencedRelation: "ledger"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "redemptions_reward_fk"
      columns: ["user_id","reward_id"]
isOneToOne: false
      referencedRelation: "rewards"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"request_log": {
                  Row: {
                    "args_hash": string,"client_request_id": string,"created_at": string,"result": NonNullable<Json>,"rpc": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "args_hash": string,"client_request_id": string,"created_at"?: string,"result": NonNullable<Json>,"rpc": string,"user_id": string
                  }
                  Update: {
                    "args_hash"?: string,"client_request_id"?: string,"created_at"?: string,"result"?: NonNullable<Json>,"rpc"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rewards": {
                  Row: {
                    "archived_at": string | null,"cost": number,"created_at": string,"icon_key": string,"id": string,"stock_remaining": number | null,"title": string,"type": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"cost": number,"created_at"?: string,"icon_key": string,"id"?: string,"stock_remaining"?: number | null,"title": string,"type": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"cost"?: number,"created_at"?: string,"icon_key"?: string,"id"?: string,"stock_remaining"?: number | null,"title"?: string,"type"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tasks": {
                  Row: {
                    "category_id": string | null,"coins": number,"completed_at": string | null,"created_at": string,"difficulty": string,"due_date": string | null,"due_time": string | null,"id": string,"notes": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"coins": number,"completed_at"?: string | null,"created_at"?: string,"difficulty": string,"due_date"?: string | null,"due_time"?: string | null,"id"?: string,"notes"?: string | null,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"coins"?: number,"completed_at"?: string | null,"created_at"?: string,"difficulty"?: string,"due_date"?: string | null,"due_time"?: string | null,"id"?: string,"notes"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_category_fk"
      columns: ["user_id","category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["user_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "cancel_timer":
{ Args: { "p_request_id": string }; Returns: Json
                           },
"check_ledger":
{ Args: Record<PropertyKey, never>; Returns: {
              "check_name": string,"sample": Json,"violations": number
            }[]
                           },
"complete_goal":
{ Args: { "p_goal_id": string,"p_request_id": string }; Returns: Json
                           },
"complete_task":
{ Args: { "p_request_id": string,"p_task_id": string }; Returns: Json
                           },
"delete_quest_log":
{ Args: { "p_log_id": string,"p_request_id": string }; Returns: Json
                           },
"get_coin_history":
{ Args: { "p_before"?: string,"p_limit"?: number }; Returns: Json
                           },
"get_month":
{ Args: { "p_month": number,"p_year": number }; Returns: Json
                           },
"get_stats":
{ Args: { "p_at"?: string,"p_range": string }; Returns: Json
                           },
"get_today":
{ Args: { "p_at"?: string }; Returns: Json
                           },
"is_due_on":
{ Args: { "p_day": string,"p_end": string,"p_schedule": Json,"p_start": string }; Returns: boolean
                           },
"is_valid_schedule":
{ Args: { "s": Json }; Returns: boolean
                           },
"is_valid_settings":
{ Args: { "s": Json }; Returns: boolean
                           },
"log_quest":
{ Args: { "p_log_date"?: string,"p_note"?: string,"p_quest_id": string,"p_request_id": string,"p_value": number }; Returns: Json
                           },
"period_bounds":
{ Args: { "p_day": string,"p_kind": string }; Returns: {
              "period_end": string,"period_start": string
            }[]
                           },
"period_day":
{ Args: { "p_ts": string,"p_user": string }; Returns: string
                           },
"period_day_pure":
{ Args: { "p_day_start": string,"p_ts": string }; Returns: string
                           },
"period_key":
{ Args: { "p_kind": string,"p_ts": string,"p_user": string }; Returns: string
                           },
"period_key_pure":
{ Args: { "p_day": string,"p_kind": string }; Returns: string
                           },
"redeem_reward":
{ Args: { "p_request_id": string,"p_reward_id": string }; Returns: Json
                           },
"start_timer":
{ Args: { "p_quest_id": string,"p_request_id": string }; Returns: Json
                           },
"stop_timer":
{ Args: { "p_confirm_long"?: boolean,"p_minutes_override"?: number,"p_request_id": string }; Returns: Json
                           },
"uncomplete_goal":
{ Args: { "p_goal_id": string,"p_request_id": string }; Returns: Json
                           },
"uncomplete_task":
{ Args: { "p_request_id": string,"p_task_id": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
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
            
          }
        }
} as const
