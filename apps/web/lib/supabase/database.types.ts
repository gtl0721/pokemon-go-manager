export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      pokemon_instance_moves: {
        Row: {
          created_at: string
          id: string
          is_elite_required: boolean
          is_legacy: boolean
          move_key: string | null
          move_name: string
          move_slot: string
          observed_at: string
          pokemon_instance_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_elite_required?: boolean
          is_legacy?: boolean
          move_key?: string | null
          move_name: string
          move_slot: string
          observed_at?: string
          pokemon_instance_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_elite_required?: boolean
          is_legacy?: boolean
          move_key?: string | null
          move_name?: string
          move_slot?: string
          observed_at?: string
          pokemon_instance_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pokemon_instance_moves_pokemon_instance_id_fkey"
            columns: ["pokemon_instance_id"]
            isOneToOne: false
            referencedRelation: "pokemon_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      pokemon_instances: {
        Row: {
          appraisal_stars: number | null
          attack_iv: number | null
          caught_at: string | null
          caught_city: string | null
          caught_country: string | null
          caught_district: string | null
          caught_location: string | null
          cp: number | null
          created_at: string
          defense_iv: number | null
          estimated_level: number | null
          gender: string | null
          height_m: number | null
          hp_current: number | null
          hp_max: number | null
          id: string
          is_best_buddy: boolean | null
          is_favorite: boolean | null
          is_lucky: boolean | null
          is_purified: boolean | null
          is_shadow: boolean | null
          is_shiny: boolean | null
          iv_percentage: number | null
          level_confidence: number | null
          nickname: string | null
          size_class: string | null
          source_upload_id: string | null
          species_id: number
          stamina_iv: number | null
          status: string
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        Insert: {
          appraisal_stars?: number | null
          attack_iv?: number | null
          caught_at?: string | null
          caught_city?: string | null
          caught_country?: string | null
          caught_district?: string | null
          caught_location?: string | null
          cp?: number | null
          created_at?: string
          defense_iv?: number | null
          estimated_level?: number | null
          gender?: string | null
          height_m?: number | null
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          is_best_buddy?: boolean | null
          is_favorite?: boolean | null
          is_lucky?: boolean | null
          is_purified?: boolean | null
          is_shadow?: boolean | null
          is_shiny?: boolean | null
          iv_percentage?: number | null
          level_confidence?: number | null
          nickname?: string | null
          size_class?: string | null
          source_upload_id?: string | null
          species_id: number
          stamina_iv?: number | null
          status?: string
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          appraisal_stars?: number | null
          attack_iv?: number | null
          caught_at?: string | null
          caught_city?: string | null
          caught_country?: string | null
          caught_district?: string | null
          caught_location?: string | null
          cp?: number | null
          created_at?: string
          defense_iv?: number | null
          estimated_level?: number | null
          gender?: string | null
          height_m?: number | null
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          is_best_buddy?: boolean | null
          is_favorite?: boolean | null
          is_lucky?: boolean | null
          is_purified?: boolean | null
          is_shadow?: boolean | null
          is_shiny?: boolean | null
          iv_percentage?: number | null
          level_confidence?: number | null
          nickname?: string | null
          size_class?: string | null
          source_upload_id?: string | null
          species_id?: number
          stamina_iv?: number | null
          status?: string
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pokemon_instances_source_upload_id_fkey"
            columns: ["source_upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pokemon_instances_species_id_fkey"
            columns: ["species_id"]
            isOneToOne: false
            referencedRelation: "pokemon_species"
            referencedColumns: ["id"]
          },
        ]
      }
      pokemon_observations: {
        Row: {
          cp: number | null
          created_at: string
          estimated_level: number | null
          hp_current: number | null
          hp_max: number | null
          id: string
          observed_at: string
          observed_moves: Json | null
          pokemon_instance_id: string
          upload_id: string | null
        }
        Insert: {
          cp?: number | null
          created_at?: string
          estimated_level?: number | null
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          observed_at?: string
          observed_moves?: Json | null
          pokemon_instance_id: string
          upload_id?: string | null
        }
        Update: {
          cp?: number | null
          created_at?: string
          estimated_level?: number | null
          hp_current?: number | null
          hp_max?: number | null
          id?: string
          observed_at?: string
          observed_moves?: Json | null
          pokemon_instance_id?: string
          upload_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pokemon_observations_pokemon_instance_id_fkey"
            columns: ["pokemon_instance_id"]
            isOneToOne: false
            referencedRelation: "pokemon_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pokemon_observations_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      pokemon_species: {
        Row: {
          can_mega: boolean
          can_primal: boolean
          canonical_name: string
          created_at: string
          dex_number: number
          form_key: string
          generation: number | null
          id: number
          is_legendary: boolean
          is_mythical: boolean
          is_selectable: boolean
          name_en: string
          name_ja: string | null
          name_zh_tw: string
          national_dex_number: number
          slug: string
          source: string
          type_1: string | null
          type_2: string | null
          updated_at: string
        }
        Insert: {
          can_mega?: boolean
          can_primal?: boolean
          canonical_name: string
          created_at?: string
          dex_number: number
          form_key?: string
          generation?: number | null
          id?: number
          is_legendary?: boolean
          is_mythical?: boolean
          is_selectable?: boolean
          name_en: string
          name_ja?: string | null
          name_zh_tw: string
          national_dex_number: number
          slug: string
          source: string
          type_1?: string | null
          type_2?: string | null
          updated_at?: string
        }
        Update: {
          can_mega?: boolean
          can_primal?: boolean
          canonical_name?: string
          created_at?: string
          dex_number?: number
          form_key?: string
          generation?: number | null
          id?: number
          is_legendary?: boolean
          is_mythical?: boolean
          is_selectable?: boolean
          name_en?: string
          name_ja?: string | null
          name_zh_tw?: string
          national_dex_number?: number
          slug?: string
          source?: string
          type_1?: string | null
          type_2?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          locale: string
          trainer_level: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          locale?: string
          trainer_level?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          locale?: string
          trainer_level?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      recognition_fields: {
        Row: {
          confidence: number
          confirmed_value: Json | null
          created_at: string
          extraction_method: string
          field_name: string
          id: string
          is_confirmed: boolean
          job_id: string
          normalized_value: Json | null
          raw_text: string | null
          roi: Json | null
          updated_at: string
        }
        Insert: {
          confidence?: number
          confirmed_value?: Json | null
          created_at?: string
          extraction_method: string
          field_name: string
          id?: string
          is_confirmed?: boolean
          job_id: string
          normalized_value?: Json | null
          raw_text?: string | null
          roi?: Json | null
          updated_at?: string
        }
        Update: {
          confidence?: number
          confirmed_value?: Json | null
          created_at?: string
          extraction_method?: string
          field_name?: string
          id?: string
          is_confirmed?: boolean
          job_id?: string
          normalized_value?: Json | null
          raw_text?: string | null
          roi?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recognition_fields_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "recognition_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      recognition_jobs: {
        Row: {
          attempt_count: number
          created_at: string
          engine_name: string | null
          engine_version: string | null
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          heartbeat_at: string | null
          id: string
          job_confidence: string | null
          lease_expires_at: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          next_attempt_at: string
          output_metadata: Json
          parser_version: string | null
          pipeline_version: string | null
          started_at: string | null
          status: string
          updated_at: string
          upload_id: string
          worker_version: string | null
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          engine_name?: string | null
          engine_version?: string | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          heartbeat_at?: string | null
          id?: string
          job_confidence?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_attempt_at?: string
          output_metadata?: Json
          parser_version?: string | null
          pipeline_version?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          upload_id: string
          worker_version?: string | null
        }
        Update: {
          attempt_count?: number
          created_at?: string
          engine_name?: string | null
          engine_version?: string | null
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          heartbeat_at?: string | null
          id?: string
          job_confidence?: string | null
          lease_expires_at?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          next_attempt_at?: string
          output_metadata?: Json
          parser_version?: string | null
          pipeline_version?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          upload_id?: string
          worker_version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recognition_jobs_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      uploads: {
        Row: {
          content_type: string | null
          created_at: string
          failure_code: string | null
          file_size_bytes: number | null
          height: number | null
          id: string
          image_hash: string | null
          original_filename: string | null
          perceptual_hash: string | null
          screen_type: string
          storage_path: string
          updated_at: string
          upload_status: string
          uploaded_at: string | null
          user_id: string
          width: number | null
        }
        Insert: {
          content_type?: string | null
          created_at?: string
          failure_code?: string | null
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          image_hash?: string | null
          original_filename?: string | null
          perceptual_hash?: string | null
          screen_type?: string
          storage_path: string
          updated_at?: string
          upload_status?: string
          uploaded_at?: string | null
          user_id: string
          width?: number | null
        }
        Update: {
          content_type?: string | null
          created_at?: string
          failure_code?: string | null
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          image_hash?: string | null
          original_filename?: string | null
          perceptual_hash?: string | null
          screen_type?: string
          storage_path?: string
          updated_at?: string
          upload_status?: string
          uploaded_at?: string | null
          user_id?: string
          width?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_upload: { Args: { p_upload_id: string }; Returns: undefined }
      claim_recognition_job: {
        Args: { p_lease_seconds?: number; p_worker_id: string }
        Returns: {
          attempt_count: number
          bucket: string
          content_type: string
          expected_height: number
          expected_size_bytes: number
          expected_width: number
          job_id: string
          lease_expires_at: string
          max_attempts: number
          owner_id: string
          storage_path: string
          upload_id: string
          worker_id: string
        }[]
      }
      complete_recognition_job: {
        Args: {
          p_engine_name: string
          p_engine_version: string
          p_fields: Json
          p_job_confidence?: string
          p_job_id: string
          p_output_metadata?: Json
          p_parser_version: string
          p_pipeline_version: string
          p_screen_type?: string
          p_worker_id: string
          p_worker_version: string
        }
        Returns: Json
      }
      complete_recognition_job_v1: {
        Args: {
          p_engine_name: string
          p_engine_version: string
          p_fields: Json
          p_job_confidence?: string
          p_job_id: string
          p_output_metadata?: Json
          p_parser_version: string
          p_pipeline_version: string
          p_screen_type?: string
          p_worker_id: string
          p_worker_version: string
        }
        Returns: Json
      }
      confirm_recognition_job: {
        Args: {
          p_confirmed_fields?: Json
          p_existing_pokemon_instance_id?: string
          p_job_id: string
          p_moves?: Json
          p_pokemon_data: Json
          p_species_id: number
        }
        Returns: string
      }
      confirm_recognition_job_v1: {
        Args: {
          p_confirmed_fields?: Json
          p_existing_pokemon_instance_id?: string
          p_job_id: string
          p_moves?: Json
          p_pokemon_data: Json
          p_species_id: number
        }
        Returns: string
      }
      confirm_recognition_job_v2: {
        Args: {
          p_confirmed_fields?: Json
          p_existing_pokemon_instance_id?: string
          p_job_id: string
          p_moves?: Json
          p_pokemon_data: Json
          p_species_id: number
        }
        Returns: string
      }
      fail_recognition_job: {
        Args: {
          p_error_code: string
          p_error_message: string
          p_job_id: string
          p_retryable: boolean
          p_worker_id: string
        }
        Returns: Json
      }
      fail_upload: {
        Args: { p_failure_code?: string; p_upload_id: string }
        Returns: undefined
      }
      finalize_upload: { Args: { p_upload_id: string }; Returns: Json }
      heartbeat_recognition_job: {
        Args: {
          p_job_id: string
          p_lease_seconds?: number
          p_worker_id: string
        }
        Returns: Json
      }
      requeue_stale_recognition_jobs: {
        Args: { p_limit?: number }
        Returns: Json
      }
      reserve_upload: {
        Args: {
          p_content_type: string
          p_file_size_bytes: number
          p_height: number
          p_original_filename: string
          p_sanitized_filename: string
          p_width: number
        }
        Returns: Json
      }
      search_pokemon_species: {
        Args: { result_limit?: number; search_query: string }
        Returns: {
          generation: number
          id: number
          name_en: string
          name_ja: string
          name_zh_tw: string
          national_dex_number: number
          slug: string
        }[]
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
