export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      accounting_accounts: {
        Row: {
          account_type: string
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          normal_balance: string
          opening_balance: number
          parent_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          normal_balance?: string
          opening_balance?: number
          parent_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          account_type?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          normal_balance?: string
          opening_balance?: number
          parent_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "accounting_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_journal_lines: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          debit: number
          id: string
          journal_id: string
          memo: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          journal_id: string
          memo?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          journal_id?: string
          memo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounting_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_journal_lines_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "accounting_journals"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_journals: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          journal_date: string
          journal_number: string
          reference: string | null
          source: string
          source_key: string | null
          status: string
          tenant_id: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          journal_date?: string
          journal_number: string
          reference?: string | null
          source?: string
          source_key?: string | null
          status?: string
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          journal_date?: string
          journal_number?: string
          reference?: string | null
          source?: string
          source_key?: string | null
          status?: string
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          setting_key: string
          setting_type: string
          setting_value: NonNullable<Json>
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          setting_key: string
          setting_type?: string
          setting_value?: NonNullable<Json>
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          setting_key?: string
          setting_type?: string
          setting_value?: NonNullable<Json>
          updated_at?: string | null
        }
        Relationships: []
      }
      attendance: {
        Row: {
          branch_id: string | null
          check_in_location: string | null
          check_in_photo_url: string | null
          check_in_time: string | null
          check_out_location: string | null
          check_out_photo_url: string | null
          check_out_time: string | null
          created_at: string | null
          id: string
          rider_id: string | null
          status: string | null
          work_date: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          check_in_location?: string | null
          check_in_photo_url?: string | null
          check_in_time?: string | null
          check_out_location?: string | null
          check_out_photo_url?: string | null
          check_out_time?: string | null
          created_at?: string | null
          id?: string
          rider_id?: string | null
          status?: string | null
          work_date?: string | null
        }
        Update: {
          branch_id?: string | null
          check_in_location?: string | null
          check_in_photo_url?: string | null
          check_in_time?: string | null
          check_out_location?: string | null
          check_out_photo_url?: string | null
          check_out_time?: string | null
          created_at?: string | null
          id?: string
          rider_id?: string | null
          status?: string | null
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_transactions: {
        Row: {
          amount: number
          balance: number | null
          bank_account_id: string | null
          batch_name: string | null
          branch_id: string | null
          category_account_id: string | null
          created_at: string
          created_by: string | null
          description: string
          direction: string
          id: string
          journal_id: string | null
          reference: string | null
          status: string
          tenant_id: string
          txn_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          balance?: number | null
          bank_account_id?: string | null
          batch_name?: string | null
          branch_id?: string | null
          category_account_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          direction?: string
          id?: string
          journal_id?: string | null
          reference?: string | null
          status?: string
          tenant_id?: string
          txn_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          balance?: number | null
          bank_account_id?: string | null
          batch_name?: string | null
          branch_id?: string | null
          category_account_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          direction?: string
          id?: string
          journal_id?: string | null
          reference?: string | null
          status?: string
          tenant_id?: string
          txn_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "accounting_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_transactions_category_account_id_fkey"
            columns: ["category_account_id"]
            isOneToOne: false
            referencedRelation: "accounting_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_transactions_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "accounting_journals"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_hub_report_assignments: {
        Row: {
          created_at: string
          id: string
          rider_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          rider_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          rider_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_hub_report_assignments_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_hub_report_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          branch_code: string | null
          branch_type: string | null
          code: string
          created_at: string | null
          customer_channel: string
          description: string | null
          id: string
          is_active: boolean | null
          latitude: number | null
          level: number | null
          longitude: number | null
          manager_id: string | null
          name: string
          parent_branch_id: string | null
          phone: string | null
          pos_service_charge_percent: number
          pos_tax_percent: number
          tenant_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          branch_code?: string | null
          branch_type?: string | null
          code: string
          created_at?: string | null
          customer_channel?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          latitude?: number | null
          level?: number | null
          longitude?: number | null
          manager_id?: string | null
          name: string
          parent_branch_id?: string | null
          phone?: string | null
          pos_service_charge_percent?: number
          pos_tax_percent?: number
          tenant_id?: string
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          branch_code?: string | null
          branch_type?: string | null
          code?: string
          created_at?: string | null
          customer_channel?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          latitude?: number | null
          level?: number | null
          longitude?: number | null
          manager_id?: string | null
          name?: string
          parent_branch_id?: string | null
          phone?: string | null
          pos_service_charge_percent?: number
          pos_tax_percent?: number
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "branches_parent_branch_id_fkey"
            columns: ["parent_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      business_customers: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          default_terms_days: number
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          default_terms_days?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          default_terms_days?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      cash_deposit_verifications: {
        Row: {
          created_at: string | null
          deposit_date: string
          id: string
          notes: string | null
          rider_id: string
          updated_at: string | null
          verified_by: string | null
          verified_cash_deposit: boolean | null
          verified_cash_sales: boolean | null
          verified_finance: boolean | null
          verified_finance_by: string | null
          verified_operational_expenses: boolean | null
          verified_outlet: boolean | null
          verified_outlet_by: string | null
          verified_qris_sales: boolean | null
          verified_total_sales: boolean | null
          verified_transfer_sales: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          deposit_date: string
          id?: string
          notes?: string | null
          rider_id: string
          updated_at?: string | null
          verified_by?: string | null
          verified_cash_deposit?: boolean | null
          verified_cash_sales?: boolean | null
          verified_finance?: boolean | null
          verified_finance_by?: string | null
          verified_operational_expenses?: boolean | null
          verified_outlet?: boolean | null
          verified_outlet_by?: string | null
          verified_qris_sales?: boolean | null
          verified_total_sales?: boolean | null
          verified_transfer_sales?: boolean | null
        }
        Update: {
          created_at?: string | null
          deposit_date?: string
          id?: string
          notes?: string | null
          rider_id?: string
          updated_at?: string | null
          verified_by?: string | null
          verified_cash_deposit?: boolean | null
          verified_cash_sales?: boolean | null
          verified_finance?: boolean | null
          verified_finance_by?: string | null
          verified_operational_expenses?: boolean | null
          verified_outlet?: boolean | null
          verified_outlet_by?: string | null
          verified_qris_sales?: boolean | null
          verified_total_sales?: boolean | null
          verified_transfer_sales?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_deposit_verifications_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_deposit_verifications_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkpoints: {
        Row: {
          address_info: string | null
          branch_id: string
          checkpoint_name: string | null
          created_at: string
          id: string
          latitude: number
          longitude: number
          notes: string | null
          rider_id: string
        }
        ComputedFields: never
        Insert: {
          address_info?: string | null
          branch_id: string
          checkpoint_name?: string | null
          created_at?: string
          id?: string
          latitude: number
          longitude: number
          notes?: string | null
          rider_id: string
        }
        Update: {
          address_info?: string | null
          branch_id?: string
          checkpoint_name?: string | null
          created_at?: string
          id?: string
          latitude?: number
          longitude?: number
          notes?: string | null
          rider_id?: string
        }
        Relationships: []
      }
      crm_message_settings: {
        Row: {
          created_at: string
          google_review_url: string
          message_template: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          google_review_url?: string
          message_template?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          google_review_url?: string
          message_template?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_message_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_access_codes: {
        Row: {
          consumed_at: string | null
          created_at: string
          created_by: string
          expires_at: string
          id: string
          member_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          member_id: string
          token_hash: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          member_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_access_codes_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_access_limits: {
        Row: {
          attempts: number
          scope: string
          window_started: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          scope: string
          window_started?: string
        }
        Update: {
          attempts?: number
          scope?: string
          window_started?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          address: string
          created_at: string | null
          id: string
          is_default: boolean | null
          label: string
          latitude: number | null
          longitude: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          label: string
          latitude?: number | null
          longitude?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          address?: string
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          label?: string
          latitude?: number | null
          longitude?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      customer_loyalty: {
        Row: {
          created_at: string | null
          customer_id: string | null
          id: string
          points_balance: number | null
          tier: string | null
          total_earned_points: number | null
          total_redeemed_points: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          customer_id?: string | null
          id?: string
          points_balance?: number | null
          tier?: string | null
          total_earned_points?: number | null
          total_redeemed_points?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string | null
          id?: string
          points_balance?: number | null
          tier?: string | null
          total_earned_points?: number | null
          total_redeemed_points?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_loyalty_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_notifications: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          id: string
          image_url: string | null
          link: string | null
          read_at: string | null
          show_popup: boolean
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          link?: string | null
          read_at?: string | null
          show_popup?: boolean
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string | null
          link?: string | null
          read_at?: string | null
          show_popup?: boolean
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      customer_onboarding_claims: {
        Row: {
          created_at: string
          points: number
          stage: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          points?: number
          stage: string
          user_id: string
        }
        Update: {
          created_at?: string
          points?: number
          stage?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_order_items: {
        Row: {
          created_at: string
          custom_options: Json | null
          id: string
          order_id: string
          price: number
          product_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_options?: Json | null
          id?: string
          order_id: string
          price: number
          product_id: string
          quantity?: number
        }
        Update: {
          created_at?: string
          custom_options?: Json | null
          id?: string
          order_id?: string
          price?: number
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_orders: {
        Row: {
          courier_code: string | null
          courier_driver_name: string | null
          courier_driver_phone: string | null
          courier_name: string | null
          courier_order_id: string | null
          courier_service_code: string | null
          courier_status: string | null
          courier_tracking_url: string | null
          courier_updated_at: string | null
          courier_waybill: string | null
          created_at: string
          delivery_address: string | null
          delivery_fee: number | null
          discount_amount: number | null
          estimated_arrival: string | null
          id: string
          latitude: number | null
          longitude: number | null
          order_type: string | null
          outlet_id: string | null
          payment_method: string | null
          qris_payment_proof_url: string | null
          redemption_code: string | null
          rejection_reason: string | null
          rider_id: string | null
          rider_profile_id: string | null
          scheduled_at: string | null
          status: string
          table_number: string | null
          tenant_id: string
          total_price: number
          updated_at: string
          user_id: string
          voucher_id: string | null
        }
        ComputedFields: never
        Insert: {
          courier_code?: string | null
          courier_driver_name?: string | null
          courier_driver_phone?: string | null
          courier_name?: string | null
          courier_order_id?: string | null
          courier_service_code?: string | null
          courier_status?: string | null
          courier_tracking_url?: string | null
          courier_updated_at?: string | null
          courier_waybill?: string | null
          created_at?: string
          delivery_address?: string | null
          delivery_fee?: number | null
          discount_amount?: number | null
          estimated_arrival?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          order_type?: string | null
          outlet_id?: string | null
          payment_method?: string | null
          qris_payment_proof_url?: string | null
          redemption_code?: string | null
          rejection_reason?: string | null
          rider_id?: string | null
          rider_profile_id?: string | null
          scheduled_at?: string | null
          status?: string
          table_number?: string | null
          tenant_id?: string
          total_price?: number
          updated_at?: string
          user_id: string
          voucher_id?: string | null
        }
        Update: {
          courier_code?: string | null
          courier_driver_name?: string | null
          courier_driver_phone?: string | null
          courier_name?: string | null
          courier_order_id?: string | null
          courier_service_code?: string | null
          courier_status?: string | null
          courier_tracking_url?: string | null
          courier_updated_at?: string | null
          courier_waybill?: string | null
          created_at?: string
          delivery_address?: string | null
          delivery_fee?: number | null
          discount_amount?: number | null
          estimated_arrival?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          order_type?: string | null
          outlet_id?: string | null
          payment_method?: string | null
          qris_payment_proof_url?: string | null
          redemption_code?: string | null
          rejection_reason?: string | null
          rider_id?: string | null
          rider_profile_id?: string | null
          scheduled_at?: string | null
          status?: string
          table_number?: string | null
          tenant_id?: string
          total_price?: number
          updated_at?: string
          user_id?: string
          voucher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_orders_outlet_id_fkey"
            columns: ["outlet_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_orders_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_orders_rider_profile_id_fkey"
            columns: ["rider_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_points_history: {
        Row: {
          change: number
          created_at: string
          description: string
          expired_processed: boolean
          expires_at: string | null
          id: string
          order_id: string | null
          reference_id: string | null
          source: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          change: number
          created_at?: string
          description: string
          expired_processed?: boolean
          expires_at?: string | null
          id?: string
          order_id?: string | null
          reference_id?: string | null
          source?: string
          status?: string
          user_id: string
        }
        Update: {
          change?: number
          created_at?: string
          description?: string
          expired_processed?: boolean
          expires_at?: string | null
          id?: string
          order_id?: string | null
          reference_id?: string | null
          source?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_points_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_points_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_referrals: {
        Row: {
          code: string
          created_at: string
          id: string
          referee_id: string
          referrer_id: string
          reward_points: number
          status: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          referee_id: string
          referrer_id: string
          reward_points?: number
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          referee_id?: string
          referrer_id?: string
          reward_points?: number
          status?: string
        }
        Relationships: []
      }
      customer_subscriptions: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          plan_id: string
          remaining_quota: number
          starts_at: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          plan_id: string
          remaining_quota?: number
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          plan_id?: string
          remaining_quota?: number
          starts_at?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_user_vouchers: {
        Row: {
          claimed_at: string
          id: string
          is_used: boolean | null
          used_at: string | null
          user_id: string
          voucher_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string
          id?: string
          is_used?: boolean | null
          used_at?: string | null
          user_id: string
          voucher_id: string
        }
        Update: {
          claimed_at?: string
          id?: string
          is_used?: boolean | null
          used_at?: string | null
          user_id?: string
          voucher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_user_vouchers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_user_vouchers_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "customer_vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_users: {
        Row: {
          address: string | null
          birthday: string | null
          branch_id: string | null
          created_at: string
          email: string | null
          gender: string | null
          id: string
          is_active: boolean
          is_online: boolean | null
          latitude: number | null
          longitude: number | null
          member_code: string | null
          name: string
          notes: string | null
          phone: string | null
          photo_url: string | null
          points: number
          registered_by: string | null
          registered_by_name: string | null
          role: string
          source_channel: string | null
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          birthday?: string | null
          branch_id?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          id?: string
          is_active?: boolean
          is_online?: boolean | null
          latitude?: number | null
          longitude?: number | null
          member_code?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          photo_url?: string | null
          points?: number
          registered_by?: string | null
          registered_by_name?: string | null
          role?: string
          source_channel?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string | null
          birthday?: string | null
          branch_id?: string | null
          created_at?: string
          email?: string | null
          gender?: string | null
          id?: string
          is_active?: boolean
          is_online?: boolean | null
          latitude?: number | null
          longitude?: number | null
          member_code?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          photo_url?: string | null
          points?: number
          registered_by?: string | null
          registered_by_name?: string | null
          role?: string
          source_channel?: string | null
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_users_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_vouchers: {
        Row: {
          code: string
          created_at: string
          description: string
          discount_type: string
          discount_value: number
          id: string
          is_active: boolean | null
          min_order: number | null
          valid_from: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description: string
          discount_type?: string
          discount_value: number
          id?: string
          is_active?: boolean | null
          min_order?: number | null
          valid_from: string
          valid_until: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          discount_type?: string
          discount_value?: number
          id?: string
          is_active?: boolean | null
          min_order?: number | null
          valid_from?: string
          valid_until?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          branch_id: string | null
          created_at: string
          customer_user_id: string | null
          email: string | null
          id: string
          is_active: boolean | null
          name: string
          phone: string | null
          rider_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          branch_id?: string | null
          created_at?: string
          customer_user_id?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          phone?: string | null
          rider_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          branch_id?: string | null
          created_at?: string
          customer_user_id?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          phone?: string | null
          rider_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_operational_expenses: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          expense_date: string
          expense_type: string
          id: string
          receipt_photo_url: string | null
          rider_id: string
          shift_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          description?: string | null
          expense_date?: string
          expense_type: string
          id?: string
          receipt_photo_url?: string | null
          rider_id: string
          shift_id?: string | null
          tenant_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          expense_date?: string
          expense_type?: string
          id?: string
          receipt_photo_url?: string | null
          rider_id?: string
          shift_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_operational_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_reports: {
        Row: {
          branch_id: string | null
          cash_collected: number | null
          created_at: string | null
          end_location: string | null
          id: string
          photos: Json | null
          report_date: string
          rider_id: string | null
          shift_id: string | null
          start_location: string | null
          total_sales: number | null
          total_transactions: number | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          cash_collected?: number | null
          created_at?: string | null
          end_location?: string | null
          id?: string
          photos?: Json | null
          report_date: string
          rider_id?: string | null
          shift_id?: string | null
          start_location?: string | null
          total_sales?: number | null
          total_transactions?: number | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          branch_id?: string | null
          cash_collected?: number | null
          created_at?: string | null
          end_location?: string | null
          id?: string
          photos?: Json | null
          report_date?: string
          rider_id?: string | null
          shift_id?: string | null
          start_location?: string | null
          total_sales?: number | null
          total_transactions?: number | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_reports_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_reports_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_reports_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "shift_management"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_reports_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_transactions: {
        Row: {
          account_type: string
          amount: number
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          fiscal_period: string | null
          id: string
          reference_number: string | null
          tenant_id: string
          transaction_id: string | null
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          account_type: string
          amount: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          fiscal_period?: string | null
          id?: string
          reference_number?: string | null
          tenant_id?: string
          transaction_id?: string | null
          transaction_type: string
        }
        Update: {
          account_type?: string
          amount?: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          fiscal_period?: string | null
          id?: string
          reference_number?: string | null
          tenant_id?: string
          transaction_id?: string | null
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_transactions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transactions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_tenant_signups: {
        Row: {
          business_type: string
          city: string | null
          company_name: string
          created_at: string
          email: string
          first_outlet_name: string | null
          id: string
          menu_template: string | null
          modules: string[]
          outlet_count: string | null
          owner_name: string
          phone: string
          plan: string
          status: string
        }
        ComputedFields: never
        Insert: {
          business_type: string
          city?: string | null
          company_name: string
          created_at?: string
          email: string
          first_outlet_name?: string | null
          id?: string
          menu_template?: string | null
          modules?: string[]
          outlet_count?: string | null
          owner_name: string
          phone: string
          plan?: string
          status?: string
        }
        Update: {
          business_type?: string
          city?: string | null
          company_name?: string
          created_at?: string
          email?: string
          first_outlet_name?: string | null
          id?: string
          menu_template?: string | null
          modules?: string[]
          outlet_count?: string | null
          owner_name?: string
          phone?: string
          plan?: string
          status?: string
        }
        Relationships: []
      }
      inventory: {
        Row: {
          branch_id: string | null
          id: string
          last_updated: string | null
          max_stock_level: number | null
          min_stock_level: number | null
          product_id: string | null
          reserved_quantity: number | null
          rider_id: string | null
          stock_quantity: number | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          id?: string
          last_updated?: string | null
          max_stock_level?: number | null
          min_stock_level?: number | null
          product_id?: string | null
          reserved_quantity?: number | null
          rider_id?: string | null
          stock_quantity?: number | null
          tenant_id?: string
        }
        Update: {
          branch_id?: string | null
          id?: string
          last_updated?: string | null
          max_stock_level?: number | null
          min_stock_level?: number | null
          product_id?: string | null
          reserved_quantity?: number | null
          rider_id?: string | null
          stock_quantity?: number | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_redemptions: {
        Row: {
          benefit_image_url: string | null
          benefit_terms: string | null
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          max_discount: number | null
          member_id: string
          min_transaction: number
          points_spent: number
          product_id: string | null
          reward_id: string | null
          reward_name: string
          status: string
          subscription_id: string | null
          updated_at: string
          used_amount: number | null
          used_at: string | null
          used_channel: string | null
          used_reference: string | null
        }
        ComputedFields: never
        Insert: {
          benefit_image_url?: string | null
          benefit_terms?: string | null
          code: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_discount?: number | null
          member_id: string
          min_transaction?: number
          points_spent?: number
          product_id?: string | null
          reward_id?: string | null
          reward_name: string
          status?: string
          subscription_id?: string | null
          updated_at?: string
          used_amount?: number | null
          used_at?: string | null
          used_channel?: string | null
          used_reference?: string | null
        }
        Update: {
          benefit_image_url?: string | null
          benefit_terms?: string | null
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          max_discount?: number | null
          member_id?: string
          min_transaction?: number
          points_spent?: number
          product_id?: string | null
          reward_id?: string | null
          reward_name?: string
          status?: string
          subscription_id?: string | null
          updated_at?: string
          used_amount?: number | null
          used_at?: string | null
          used_channel?: string | null
          used_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_redemptions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "loyalty_rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_redemptions_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "customer_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_rewards: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          points_required: number
          reward_name: string
          reward_type: string
          reward_value: Json | null
          stock_quantity: number | null
          tenant_id: string
          updated_at: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          points_required: number
          reward_name: string
          reward_type: string
          reward_value?: Json | null
          stock_quantity?: number | null
          tenant_id?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          points_required?: number
          reward_name?: string
          reward_type?: string
          reward_value?: Json | null
          stock_quantity?: number | null
          tenant_id?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_rewards_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_tiers: {
        Row: {
          benefits: Json | null
          created_at: string | null
          discount_percentage: number | null
          id: string
          min_points: number
          tenant_id: string
          tier_color: string | null
          tier_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          benefits?: Json | null
          created_at?: string | null
          discount_percentage?: number | null
          id?: string
          min_points: number
          tenant_id?: string
          tier_color?: string | null
          tier_name: string
          updated_at?: string | null
        }
        Update: {
          benefits?: Json | null
          created_at?: string | null
          discount_percentage?: number | null
          id?: string
          min_points?: number
          tenant_id?: string
          tier_color?: string | null
          tier_name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_tiers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      material_units: {
        Row: {
          created_at: string
          factor: number
          id: string
          material_id: string
          unit_name: string
          use_for_opname: boolean
          use_for_purchase: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          factor?: number
          id?: string
          material_id: string
          unit_name: string
          use_for_opname?: boolean
          use_for_purchase?: boolean
        }
        Update: {
          created_at?: string
          factor?: number
          id?: string
          material_id?: string
          unit_name?: string
          use_for_opname?: boolean
          use_for_purchase?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "material_units_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_modifier_groups: {
        Row: {
          created_at: string
          default_option: string | null
          id: string
          is_active: boolean
          multi: boolean
          name: string
          options: NonNullable<Json>
          required: boolean
          scope_type: string
          scope_values: string[]
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_option?: string | null
          id?: string
          is_active?: boolean
          multi?: boolean
          name: string
          options?: NonNullable<Json>
          required?: boolean
          scope_type?: string
          scope_values?: string[]
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_option?: string | null
          id?: string
          is_active?: boolean
          multi?: boolean
          name?: string
          options?: NonNullable<Json>
          required?: boolean
          scope_type?: string
          scope_values?: string[]
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      operational_expenses: {
        Row: {
          amount: number
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          expense_category: string
          expense_date: string | null
          id: string
          is_recurring: boolean | null
          recurring_frequency: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expense_category: string
          expense_date?: string | null
          id?: string
          is_recurring?: boolean | null
          recurring_frequency?: string | null
          tenant_id?: string
        }
        Update: {
          amount?: number
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expense_category?: string
          expense_date?: string | null
          id?: string
          is_recurring?: boolean | null
          recurring_frequency?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operational_expenses_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operational_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          created_at: string | null
          id: string
          latitude: number | null
          longitude: number | null
          notes: string | null
          order_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          order_id: string
          status: string
        }
        Update: {
          created_at?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          order_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "customer_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_purchases: {
        Row: {
          amount: number
          benefits: NonNullable<Json>
          created_at: string
          id: string
          member_id: string
          payment_url: string | null
          period_days: number
          plan_id: string
          plan_name: string
          status: string
          subscription_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          benefits: NonNullable<Json>
          created_at?: string
          id?: string
          member_id: string
          payment_url?: string | null
          period_days: number
          plan_id: string
          plan_name: string
          status?: string
          subscription_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          benefits?: NonNullable<Json>
          created_at?: string
          id?: string
          member_id?: string
          payment_url?: string | null
          period_days?: number
          plan_id?: string
          plan_name?: string
          status?: string
          subscription_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_purchases_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_purchases_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_purchases_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "customer_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_branch_settings: {
        Row: {
          branch_id: string
          cash_in_categories: string[]
          cash_out_categories: string[]
          created_at: string
          hidden_product_ids: string[]
          order_mode_pricing: NonNullable<Json>
          order_modes: string[]
          payment_methods: NonNullable<Json>
          queue_reset: string
          sold_out_product_ids: string[]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          cash_in_categories?: string[]
          cash_out_categories?: string[]
          created_at?: string
          hidden_product_ids?: string[]
          order_mode_pricing?: NonNullable<Json>
          order_modes?: string[]
          payment_methods?: NonNullable<Json>
          queue_reset?: string
          sold_out_product_ids?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          cash_in_categories?: string[]
          cash_out_categories?: string[]
          created_at?: string
          hidden_product_ids?: string[]
          order_mode_pricing?: NonNullable<Json>
          order_modes?: string[]
          payment_methods?: NonNullable<Json>
          queue_reset?: string
          sold_out_product_ids?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_branch_settings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_bundles: {
        Row: {
          applicable_branch_ids: string[] | null
          components: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          price: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applicable_branch_ids?: string[] | null
          components?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          price?: number
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          applicable_branch_ids?: string[] | null
          components?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          price?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_bundles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_cash_movements: {
        Row: {
          amount: number
          branch_id: string
          category: string | null
          created_at: string
          id: string
          kasir_id: string
          movement_type: string
          reason: string | null
          shift_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          category?: string | null
          created_at?: string
          id?: string
          kasir_id: string
          movement_type: string
          reason?: string | null
          shift_id: string
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string | null
          created_at?: string
          id?: string
          kasir_id?: string
          movement_type?: string
          reason?: string | null
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_cash_movements_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "pos_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_display_settings: {
        Row: {
          branch_id: string
          media_items: NonNullable<Json>
          running_text: string | null
          updated_at: string
          updated_by: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          media_items?: NonNullable<Json>
          running_text?: string | null
          updated_at?: string
          updated_by?: string | null
          video_url?: string | null
        }
        Update: {
          branch_id?: string
          media_items?: NonNullable<Json>
          running_text?: string | null
          updated_at?: string
          updated_by?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_display_settings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_held_bills: {
        Row: {
          branch_id: string
          cashier_name: string | null
          created_at: string
          created_by: string | null
          customer_name: string | null
          discount_bill: number
          id: string
          items: NonNullable<Json>
          label: string
          member_id: string | null
          order_type: string | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          cashier_name?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          discount_bill?: number
          id?: string
          items?: NonNullable<Json>
          label: string
          member_id?: string | null
          order_type?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          cashier_name?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          discount_bill?: number
          id?: string
          items?: NonNullable<Json>
          label?: string
          member_id?: string | null
          order_type?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      pos_kds_devices: {
        Row: {
          branch_id: string
          created_at: string
          token: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          token?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_kds_devices_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_kds_ticket_items: {
        Row: {
          created_at: string
          done_at: string | null
          id: string
          is_done: boolean
          notes: string | null
          product_id: string | null
          product_name: string
          qty: number
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          id?: string
          is_done?: boolean
          notes?: string | null
          product_id?: string | null
          product_name: string
          qty?: number
          ticket_id: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          id?: string
          is_done?: boolean
          notes?: string | null
          product_id?: string | null
          product_name?: string
          qty?: number
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_kds_ticket_items_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "pos_kds_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_kds_tickets: {
        Row: {
          branch_id: string
          created_at: string
          customer_name: string | null
          external_order_id: string | null
          id: string
          notes: string | null
          order_type: string | null
          queue_number: number | null
          ready_at: string | null
          served_at: string | null
          started_at: string | null
          status: string
          table_number: string | null
          tenant_id: string
          transaction_id: string
          transaction_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          customer_name?: string | null
          external_order_id?: string | null
          id?: string
          notes?: string | null
          order_type?: string | null
          queue_number?: number | null
          ready_at?: string | null
          served_at?: string | null
          started_at?: string | null
          status?: string
          table_number?: string | null
          tenant_id?: string
          transaction_id: string
          transaction_number?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          customer_name?: string | null
          external_order_id?: string | null
          id?: string
          notes?: string | null
          order_type?: string | null
          queue_number?: number | null
          ready_at?: string | null
          served_at?: string | null
          started_at?: string | null
          status?: string
          table_number?: string | null
          tenant_id?: string
          transaction_id?: string
          transaction_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_kds_tickets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_printer_settings: {
        Row: {
          branch_id: string
          config: NonNullable<Json>
          created_at: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          branch_id?: string
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_printer_settings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_promotions: {
        Row: {
          applicable_branch_ids: string[] | null
          applicable_product_ids: string[] | null
          created_at: string
          created_by: string | null
          description: string | null
          end_at: string | null
          hour_end: number | null
          hour_start: number | null
          id: string
          is_active: boolean
          min_purchase: number
          name: string
          promo_type: string
          scope: string
          start_at: string | null
          tenant_id: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          applicable_branch_ids?: string[] | null
          applicable_product_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at?: string | null
          hour_end?: number | null
          hour_start?: number | null
          id?: string
          is_active?: boolean
          min_purchase?: number
          name: string
          promo_type: string
          scope?: string
          start_at?: string | null
          tenant_id?: string
          updated_at?: string
          value?: number
        }
        Update: {
          applicable_branch_ids?: string[] | null
          applicable_product_ids?: string[] | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_at?: string | null
          hour_end?: number | null
          hour_start?: number | null
          id?: string
          is_active?: boolean
          min_purchase?: number
          name?: string
          promo_type?: string
          scope?: string
          start_at?: string | null
          tenant_id?: string
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "pos_promotions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_shifts: {
        Row: {
          branch_id: string
          cash_difference: number | null
          cashier_name: string | null
          closed_at: string | null
          closing_cash: number | null
          created_at: string
          expected_cash: number | null
          id: string
          kasir_id: string
          notes: string | null
          opened_at: string
          opening_cash: number
          shift_type: string
          status: string
          tenant_id: string
          total_cash_in: number
          total_cash_out: number
          total_sales: number
          total_transactions: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          cash_difference?: number | null
          cashier_name?: string | null
          closed_at?: string | null
          closing_cash?: number | null
          created_at?: string
          expected_cash?: number | null
          id?: string
          kasir_id: string
          notes?: string | null
          opened_at?: string
          opening_cash?: number
          shift_type?: string
          status?: string
          tenant_id?: string
          total_cash_in?: number
          total_cash_out?: number
          total_sales?: number
          total_transactions?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          cash_difference?: number | null
          cashier_name?: string | null
          closed_at?: string | null
          closing_cash?: number | null
          created_at?: string
          expected_cash?: number | null
          id?: string
          kasir_id?: string
          notes?: string | null
          opened_at?: string
          opening_cash?: number
          shift_type?: string
          status?: string
          tenant_id?: string
          total_cash_in?: number
          total_cash_out?: number
          total_sales?: number
          total_transactions?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_shifts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_table_sections: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      pos_tables: {
        Row: {
          branch_id: string
          capacity: number
          created_at: string
          current_total: number
          guest_count: number | null
          guest_name: string | null
          id: string
          is_active: boolean
          merged_into: string | null
          occupied_at: string | null
          open_bill: Json | null
          section_id: string | null
          shape: string
          sort_order: number
          status: string
          table_number: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          capacity?: number
          created_at?: string
          current_total?: number
          guest_count?: number | null
          guest_name?: string | null
          id?: string
          is_active?: boolean
          merged_into?: string | null
          occupied_at?: string | null
          open_bill?: Json | null
          section_id?: string | null
          shape?: string
          sort_order?: number
          status?: string
          table_number: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          capacity?: number
          created_at?: string
          current_total?: number
          guest_count?: number | null
          guest_name?: string | null
          id?: string
          is_active?: boolean
          merged_into?: string | null
          occupied_at?: string | null
          open_bill?: Json | null
          section_id?: string | null
          shape?: string
          sort_order?: number
          status?: string
          table_number?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_tables_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "pos_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_tables_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "pos_table_sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_tables_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_transaction_items: {
        Row: {
          category: string | null
          created_at: string
          discount_item: number
          id: string
          notes: string | null
          price: number
          product_code: string | null
          product_id: string | null
          product_name: string
          qty: number
          size: string | null
          subtotal_item: number
          transaction_id: string
          void_amount: number
          void_at: string | null
          void_by: string | null
          void_qty: number
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          discount_item?: number
          id?: string
          notes?: string | null
          price?: number
          product_code?: string | null
          product_id?: string | null
          product_name: string
          qty?: number
          size?: string | null
          subtotal_item?: number
          transaction_id: string
          void_amount?: number
          void_at?: string | null
          void_by?: string | null
          void_qty?: number
          void_reason?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          discount_item?: number
          id?: string
          notes?: string | null
          price?: number
          product_code?: string | null
          product_id?: string | null
          product_name?: string
          qty?: number
          size?: string | null
          subtotal_item?: number
          transaction_id?: string
          void_amount?: number
          void_at?: string | null
          void_by?: string | null
          void_qty?: number
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "pos_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_transactions: {
        Row: {
          amount_1: number
          amount_2: number
          branch_id: string
          cash_received: number
          cashier_name: string | null
          change_amount: number
          created_at: string
          customer_id: string | null
          customer_name: string | null
          discount_bill: number
          discount_item: number
          external_order_id: string | null
          id: string
          kasir_id: string
          kitchen_status: string | null
          member_discount_amount: number
          member_id: string | null
          notes: string | null
          order_type: string
          paid_at: string | null
          parent_transaction_id: string | null
          payment_method_1: string | null
          payment_method_2: string | null
          point_earned: number
          point_redeemed: number
          queue_number: number | null
          redemption_code: string | null
          refund_total: number
          service_charge: number
          shift_id: string | null
          status: string
          subtotal: number
          table_number: string | null
          tax: number
          tenant_id: string
          total: number
          transaction_number: string
          void_at: string | null
          void_by: string | null
          void_reason: string | null
        }
        ComputedFields: never
        Insert: {
          amount_1?: number
          amount_2?: number
          branch_id: string
          cash_received?: number
          cashier_name?: string | null
          change_amount?: number
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          discount_bill?: number
          discount_item?: number
          external_order_id?: string | null
          id?: string
          kasir_id: string
          kitchen_status?: string | null
          member_discount_amount?: number
          member_id?: string | null
          notes?: string | null
          order_type?: string
          paid_at?: string | null
          parent_transaction_id?: string | null
          payment_method_1?: string | null
          payment_method_2?: string | null
          point_earned?: number
          point_redeemed?: number
          queue_number?: number | null
          redemption_code?: string | null
          refund_total?: number
          service_charge?: number
          shift_id?: string | null
          status?: string
          subtotal?: number
          table_number?: string | null
          tax?: number
          tenant_id?: string
          total?: number
          transaction_number: string
          void_at?: string | null
          void_by?: string | null
          void_reason?: string | null
        }
        Update: {
          amount_1?: number
          amount_2?: number
          branch_id?: string
          cash_received?: number
          cashier_name?: string | null
          change_amount?: number
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          discount_bill?: number
          discount_item?: number
          external_order_id?: string | null
          id?: string
          kasir_id?: string
          kitchen_status?: string | null
          member_discount_amount?: number
          member_id?: string | null
          notes?: string | null
          order_type?: string
          paid_at?: string | null
          parent_transaction_id?: string | null
          payment_method_1?: string | null
          payment_method_2?: string | null
          point_earned?: number
          point_redeemed?: number
          queue_number?: number | null
          redemption_code?: string | null
          refund_total?: number
          service_charge?: number
          shift_id?: string | null
          status?: string
          subtotal?: number
          table_number?: string | null
          tax?: number
          tenant_id?: string
          total?: number
          transaction_number?: string
          void_at?: string | null
          void_by?: string | null
          void_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_transactions_parent_transaction_id_fkey"
            columns: ["parent_transaction_id"]
            isOneToOne: false
            referencedRelation: "pos_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_transactions_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "pos_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_tv_pair_codes: {
        Row: {
          branch_id: string
          code: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          code: string
          created_at?: string
        }
        Update: {
          branch_id?: string
          code?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_tv_pair_codes_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: true
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_vouchers: {
        Row: {
          code: string
          created_at: string
          customer_id: string | null
          id: string
          is_used: boolean
          promotion_id: string | null
          tenant_id: string
          used_at: string | null
          used_by_transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          customer_id?: string | null
          id?: string
          is_used?: boolean
          promotion_id?: string | null
          tenant_id?: string
          used_at?: string | null
          used_by_transaction_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          customer_id?: string | null
          id?: string
          is_used?: boolean
          promotion_id?: string | null
          tenant_id?: string
          used_at?: string | null
          used_by_transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pos_vouchers_promotion_id_fkey"
            columns: ["promotion_id"]
            isOneToOne: false
            referencedRelation: "pos_promotions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_vouchers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_price_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          field_name: string
          id: string
          new_value: number
          notes: string | null
          old_value: number
          product_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          field_name: string
          id?: string
          new_value: number
          notes?: string | null
          old_value: number
          product_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          field_name?: string
          id?: string
          new_value?: number
          notes?: string | null
          old_value?: number
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_price_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_price_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_recipes: {
        Row: {
          created_at: string
          id: string
          material_id: string
          product_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          material_id: string
          product_id: string
          quantity?: number
        }
        Update: {
          created_at?: string
          id?: string
          material_id?: string
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_recipes_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_recipes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_waste: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          hpp: number
          id: string
          notes: string | null
          product_id: string
          quantity: number
          rider_id: string
          total_waste: number | null
          waste_reason: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          hpp?: number
          id?: string
          notes?: string | null
          product_id: string
          quantity: number
          rider_id: string
          total_waste?: never
          waste_reason: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          hpp?: number
          id?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          rider_id?: string
          total_waste?: never
          waste_reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_waste_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_waste_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_waste_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_waste_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      production_batches: {
        Row: {
          batch_number: number
          branch_id: string
          created_at: string
          created_by: string
          id: string
          produced_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number: number
          branch_id: string
          created_at?: string
          created_by: string
          id?: string
          produced_at?: string
        }
        Update: {
          batch_number?: number
          branch_id?: string
          created_at?: string
          created_by?: string
          id?: string
          produced_at?: string
        }
        Relationships: []
      }
      production_items: {
        Row: {
          batch_id: string
          cost_per_unit: number | null
          created_at: string
          id: string
          product_id: string
          quantity: number
          total_cost: number | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          cost_per_unit?: number | null
          created_at?: string
          id?: string
          product_id: string
          quantity?: number
          total_cost?: never
        }
        Update: {
          batch_id?: string
          cost_per_unit?: number | null
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          total_cost?: never
        }
        Relationships: [
          {
            foreignKeyName: "production_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "production_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand: string | null
          category: string | null
          ck_price: number | null
          code: string
          cost_price: number | null
          created_at: string | null
          custom_options: Json | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_pos_favorite: boolean
          modifier_group_ids: string[] | null
          name: string
          price: number
          shelf_life_days: number | null
          short_name: string | null
          show_in_customer_app: boolean
          show_in_rider_app: boolean
          sub_category: string | null
          tenant_id: string
          track_stock: boolean
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category?: string | null
          ck_price?: number | null
          code: string
          cost_price?: number | null
          created_at?: string | null
          custom_options?: Json | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_pos_favorite?: boolean
          modifier_group_ids?: string[] | null
          name: string
          price: number
          shelf_life_days?: number | null
          short_name?: string | null
          show_in_customer_app?: boolean
          show_in_rider_app?: boolean
          sub_category?: string | null
          tenant_id?: string
          track_stock?: boolean
          updated_at?: string | null
        }
        Update: {
          brand?: string | null
          category?: string | null
          ck_price?: number | null
          code?: string
          cost_price?: number | null
          created_at?: string | null
          custom_options?: Json | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_pos_favorite?: boolean
          modifier_group_ids?: string[] | null
          name?: string
          price?: number
          shelf_life_days?: number | null
          short_name?: string | null
          show_in_customer_app?: boolean
          show_in_rider_app?: boolean
          sub_category?: string | null
          tenant_id?: string
          track_stock?: boolean
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          app_access_type: Database["public"]["Enums"]["app_access_type"] | null
          branch_id: string | null
          created_at: string | null
          full_name: string
          id: string
          is_active: boolean | null
          last_known_lat: number | null
          last_known_lng: number | null
          location_updated_at: string | null
          phone: string | null
          photo_url: string | null
          pos_pin_hash: string | null
          role: Database["public"]["Enums"]["user_role"]
          tenant_id: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          app_access_type?:
            | Database["public"]["Enums"]["app_access_type"]
            | null
          branch_id?: string | null
          created_at?: string | null
          full_name: string
          id?: string
          is_active?: boolean | null
          last_known_lat?: number | null
          last_known_lng?: number | null
          location_updated_at?: string | null
          phone?: string | null
          photo_url?: string | null
          pos_pin_hash?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          tenant_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          app_access_type?:
            | Database["public"]["Enums"]["app_access_type"]
            | null
          branch_id?: string | null
          created_at?: string | null
          full_name?: string
          id?: string
          is_active?: boolean | null
          last_known_lat?: number | null
          last_known_lng?: number | null
          location_updated_at?: string | null
          phone?: string | null
          photo_url?: string | null
          pos_pin_hash?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          tenant_id?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_profiles_branch_id"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_banners: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          display_order: number | null
          id: string
          image_url: string
          is_active: boolean | null
          link_url: string | null
          placement: string
          tenant_id: string
          title: string
          updated_at: string | null
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          image_url: string
          is_active?: boolean | null
          link_url?: string | null
          placement?: string
          tenant_id?: string
          title: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          image_url?: string
          is_active?: boolean | null
          link_url?: string | null
          placement?: string
          tenant_id?: string
          title?: string
          updated_at?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_banners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_banners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_items: {
        Row: {
          cost_per_unit: number
          created_at: string
          id: string
          product_id: string
          purchase_id: string
          quantity: number
          total_cost: number
        }
        ComputedFields: never
        Insert: {
          cost_per_unit?: number
          created_at?: string
          id?: string
          product_id: string
          purchase_id: string
          quantity?: number
          total_cost?: number
        }
        Update: {
          cost_per_unit?: number
          created_at?: string
          id?: string
          product_id?: string
          purchase_id?: string
          quantity?: number
          total_cost?: number
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          created_at: string
          factor: number
          id: string
          material_id: string
          po_id: string
          quantity: number
          received_quantity: number | null
          supplier_item_name: string | null
          unit_name: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          factor?: number
          id?: string
          material_id: string
          po_id: string
          quantity?: number
          received_quantity?: number | null
          supplier_item_name?: string | null
          unit_name: string
          unit_price?: number
        }
        Update: {
          created_at?: string
          factor?: number
          id?: string
          material_id?: string
          po_id?: string
          quantity?: number
          received_quantity?: number | null
          supplier_item_name?: string | null
          unit_name?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          due_date: string | null
          expected_date: string | null
          id: string
          invoice_date: string | null
          invoice_image_path: string | null
          invoice_number: string | null
          notes: string | null
          order_date: string
          paid_amount: number
          po_number: string
          received_at: string | null
          status: string
          supplier_id: string | null
          tenant_id: string
          terms_days: number
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          expected_date?: string | null
          id?: string
          invoice_date?: string | null
          invoice_image_path?: string | null
          invoice_number?: string | null
          notes?: string | null
          order_date?: string
          paid_amount?: number
          po_number: string
          received_at?: string | null
          status?: string
          supplier_id?: string | null
          tenant_id?: string
          terms_days?: number
          total_amount?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          expected_date?: string | null
          id?: string
          invoice_date?: string | null
          invoice_image_path?: string | null
          invoice_number?: string | null
          notes?: string | null
          order_date?: string
          paid_amount?: number
          po_number?: string
          received_at?: string | null
          status?: string
          supplier_id?: string | null
          tenant_id?: string
          terms_days?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: string
          notes: string | null
          paid_at: string
          po_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          po_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          po_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_payments_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          purchase_date: string
          purchase_number: string
          status: string
          supplier_name: string
          tenant_id: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          purchase_date?: string
          purchase_number: string
          status?: string
          supplier_name: string
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          purchase_date?: string
          purchase_number?: string
          status?: string
          supplier_name?: string
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string | null
          id: string
          platform: string
          token: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          platform: string
          token: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          platform?: string
          token?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      raw_material_movements: {
        Row: {
          branch_id: string
          created_at: string
          created_by: string | null
          id: string
          material_id: string
          movement_type: string
          notes: string | null
          quantity: number
          reference_id: string | null
          reference_type: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          material_id: string
          movement_type: string
          notes?: string | null
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          unit_cost?: number | null
        }
        Update: {
          branch_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          material_id?: string
          movement_type?: string
          notes?: string | null
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "raw_material_movements_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_material_stock: {
        Row: {
          branch_id: string
          id: string
          material_id: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          id?: string
          material_id: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string
          id?: string
          material_id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "raw_material_stock_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      raw_materials: {
        Row: {
          category: string
          code: string | null
          cost_per_unit: number
          created_at: string
          id: string
          is_active: boolean
          material_type: string
          min_stock: number
          name: string
          tenant_id: string
          track_stock: boolean
          unit: string
          updated_at: string
          yield_quantity: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          code?: string | null
          cost_per_unit?: number
          created_at?: string
          id?: string
          is_active?: boolean
          material_type?: string
          min_stock?: number
          name: string
          tenant_id?: string
          track_stock?: boolean
          unit?: string
          updated_at?: string
          yield_quantity?: number
        }
        Update: {
          category?: string
          code?: string | null
          cost_per_unit?: number
          created_at?: string
          id?: string
          is_active?: boolean
          material_type?: string
          min_stock?: number
          name?: string
          tenant_id?: string
          track_stock?: boolean
          unit?: string
          updated_at?: string
          yield_quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "raw_materials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_kasbon: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          kasbon_date: string
          notes: string | null
          rider_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kasbon_date: string
          notes?: string | null
          rider_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kasbon_date?: string
          notes?: string | null
          rider_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      rider_locations: {
        Row: {
          accuracy: number | null
          heading: number | null
          id: string
          latitude: number
          longitude: number
          rider_id: string
          speed: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          rider_id: string
          speed?: number | null
          updated_at?: string
        }
        Update: {
          accuracy?: number | null
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          rider_id?: string
          speed?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_locations_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_stock_request_items: {
        Row: {
          approved_qty: number | null
          created_at: string
          id: string
          product_id: string
          request_id: string
          requested_qty: number
          transfer_price: number
        }
        ComputedFields: never
        Insert: {
          approved_qty?: number | null
          created_at?: string
          id?: string
          product_id: string
          request_id: string
          requested_qty: number
          transfer_price?: number
        }
        Update: {
          approved_qty?: number | null
          created_at?: string
          id?: string
          product_id?: string
          request_id?: string
          requested_qty?: number
          transfer_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "rider_stock_request_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_stock_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "rider_stock_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_stock_requests: {
        Row: {
          created_at: string
          hub_branch_id: string
          hub_notes: string | null
          id: string
          notes: string | null
          processed_by: string | null
          rider_id: string
          status: string
          tenant_id: string
          total_transfer_value: number
          transferred_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hub_branch_id: string
          hub_notes?: string | null
          id?: string
          notes?: string | null
          processed_by?: string | null
          rider_id: string
          status?: string
          tenant_id?: string
          total_transfer_value?: number
          transferred_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          hub_branch_id?: string
          hub_notes?: string | null
          id?: string
          notes?: string | null
          processed_by?: string | null
          rider_id?: string
          status?: string
          tenant_id?: string
          total_transfer_value?: number
          transferred_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_stock_requests_hub_branch_id_fkey"
            columns: ["hub_branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_stock_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_invoice_items: {
        Row: {
          created_at: string
          description: string
          id: string
          invoice_id: string
          product_id: string | null
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          product_id?: string | null
          quantity?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          product_id?: string | null
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "sales_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoice_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_invoices: {
        Row: {
          branch_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          discount_amount: number
          doc_number: string
          doc_type: string
          due_date: string | null
          event_date: string | null
          id: string
          issue_date: string
          notes: string | null
          paid_amount: number
          status: string
          subtotal: number
          tax_percent: number
          tenant_id: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount_amount?: number
          doc_number: string
          doc_type?: string
          due_date?: string | null
          event_date?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          paid_amount?: number
          status?: string
          subtotal?: number
          tax_percent?: number
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount_amount?: number
          doc_number?: string
          doc_type?: string
          due_date?: string | null
          event_date?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          paid_amount?: number
          status?: string
          subtotal?: number
          tax_percent?: number
          tenant_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_invoices_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "business_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_management: {
        Row: {
          branch_id: string
          cash_collected: number | null
          created_at: string | null
          id: string
          notes: string | null
          report_submitted: boolean | null
          report_verified: boolean | null
          rider_id: string
          selisih_stok_amount: number
          selisih_stok_detail: NonNullable<Json>
          shift_date: string
          shift_end_time: string | null
          shift_number: number
          shift_start_time: string | null
          status: string
          tenant_id: string
          total_sales: number | null
          total_transactions: number | null
          updated_at: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          cash_collected?: number | null
          created_at?: string | null
          id?: string
          notes?: string | null
          report_submitted?: boolean | null
          report_verified?: boolean | null
          rider_id: string
          selisih_stok_amount?: number
          selisih_stok_detail?: NonNullable<Json>
          shift_date?: string
          shift_end_time?: string | null
          shift_number?: number
          shift_start_time?: string | null
          status?: string
          tenant_id?: string
          total_sales?: number | null
          total_transactions?: number | null
          updated_at?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          branch_id?: string
          cash_collected?: number | null
          created_at?: string | null
          id?: string
          notes?: string | null
          report_submitted?: boolean | null
          report_verified?: boolean | null
          rider_id?: string
          selisih_stok_amount?: number
          selisih_stok_detail?: NonNullable<Json>
          shift_date?: string
          shift_end_time?: string | null
          shift_number?: number
          shift_start_time?: string | null
          status?: string
          tenant_id?: string
          total_sales?: number | null
          total_transactions?: number | null
          updated_at?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shift_management_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      spatial_ref_sys: {
        Row: {
          auth_name: string | null
          auth_srid: number | null
          proj4text: string | null
          srid: number
          srtext: string | null
        }
        ComputedFields: never
        Insert: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid: number
          srtext?: string | null
        }
        Update: {
          auth_name?: string | null
          auth_srid?: number | null
          proj4text?: string | null
          srid?: number
          srtext?: string | null
        }
        Relationships: []
      }
      stock_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          alert_type: string
          branch_id: string | null
          created_at: string | null
          current_qty: number
          id: string
          is_acknowledged: boolean | null
          message: string
          product_id: string
          resolved_at: string | null
          rider_id: string | null
          severity: string
          threshold_qty: number | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type: string
          branch_id?: string | null
          created_at?: string | null
          current_qty: number
          id?: string
          is_acknowledged?: boolean | null
          message: string
          product_id: string
          resolved_at?: string | null
          rider_id?: string | null
          severity?: string
          threshold_qty?: number | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type?: string
          branch_id?: string | null
          created_at?: string | null
          current_qty?: number
          id?: string
          is_acknowledged?: boolean | null
          message?: string
          product_id?: string
          resolved_at?: string | null
          rider_id?: string | null
          severity?: string
          threshold_qty?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          actual_delivery_date: string | null
          approved_at: string | null
          approved_by: string | null
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          expected_delivery_date: string | null
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          product_id: string | null
          quantity: number
          reference_id: string | null
          reference_type: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          requires_approval: boolean | null
          rider_id: string | null
          status: string | null
          tenant_id: string
          verification_photo_url: string | null
        }
        ComputedFields: never
        Insert: {
          actual_delivery_date?: string | null
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          expected_delivery_date?: string | null
          id?: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          product_id?: string | null
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requires_approval?: boolean | null
          rider_id?: string | null
          status?: string | null
          tenant_id?: string
          verification_photo_url?: string | null
        }
        Update: {
          actual_delivery_date?: string | null
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          expected_delivery_date?: string | null
          id?: string
          movement_type?: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          product_id?: string | null
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          requires_approval?: boolean | null
          rider_id?: string | null
          status?: string | null
          tenant_id?: string
          verification_photo_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_opname: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          branch_id: string | null
          created_at: string | null
          created_by: string | null
          id: string
          notes: string | null
          opname_date: string
          opname_number: string
          rejected_reason: string | null
          rider_id: string | null
          status: string
          submitted_at: string | null
          total_items: number | null
          total_variance_qty: number | null
          total_variance_value: number | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          opname_date?: string
          opname_number: string
          rejected_reason?: string | null
          rider_id?: string | null
          status?: string
          submitted_at?: string | null
          total_items?: number | null
          total_variance_qty?: number | null
          total_variance_value?: number | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          opname_date?: string
          opname_number?: string
          rejected_reason?: string | null
          rider_id?: string | null
          status?: string
          submitted_at?: string | null
          total_items?: number | null
          total_variance_qty?: number | null
          total_variance_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_opname_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_opname_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_opname_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_opname_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_opname_items: {
        Row: {
          actual_qty: number
          created_at: string | null
          id: string
          notes: string | null
          opname_id: string
          product_id: string
          system_qty: number
          unit_cost: number | null
          variance_qty: number | null
          variance_value: number | null
        }
        ComputedFields: never
        Insert: {
          actual_qty?: number
          created_at?: string | null
          id?: string
          notes?: string | null
          opname_id: string
          product_id: string
          system_qty?: number
          unit_cost?: number | null
          variance_qty?: never
          variance_value?: never
        }
        Update: {
          actual_qty?: number
          created_at?: string | null
          id?: string
          notes?: string | null
          opname_id?: string
          product_id?: string
          system_qty?: number
          unit_cost?: number | null
          variance_qty?: never
          variance_value?: never
        }
        Relationships: [
          {
            foreignKeyName: "stock_opname_items_opname_id_fkey"
            columns: ["opname_id"]
            isOneToOne: false
            referencedRelation: "stock_opname"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_opname_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_reservations: {
        Row: {
          branch_id: string | null
          cancelled_at: string | null
          created_at: string | null
          expires_at: string | null
          fulfilled_at: string | null
          id: string
          product_id: string
          quantity: number
          reference_id: string
          reference_type: string
          rider_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          cancelled_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          fulfilled_at?: string | null
          id?: string
          product_id: string
          quantity: number
          reference_id: string
          reference_type: string
          rider_id?: string | null
          status?: string
        }
        Update: {
          branch_id?: string | null
          cancelled_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          fulfilled_at?: string | null
          id?: string
          product_id?: string
          quantity?: number
          reference_id?: string
          reference_type?: string
          rider_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          benefits: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_best: boolean
          name: string
          period_days: number
          price: number
          quota: number
          tenant_id: string
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          benefits?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_best?: boolean
          name: string
          period_days?: number
          price?: number
          quota?: number
          tenant_id?: string
          tier?: string
          updated_at?: string
        }
        Update: {
          benefits?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_best?: boolean
          name?: string
          period_days?: number
          price?: number
          quota?: number
          tenant_id?: string
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      supplier_item_aliases: {
        Row: {
          alias_key: string | null
          alias_name: string
          created_at: string
          factor: number
          id: string
          material_id: string
          supplier_id: string | null
          tenant_id: string
          unit_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alias_key?: never
          alias_name: string
          created_at?: string
          factor?: number
          id?: string
          material_id: string
          supplier_id?: string | null
          tenant_id?: string
          unit_name?: string | null
          updated_at?: string
        }
        Update: {
          alias_key?: never
          alias_name?: string
          created_at?: string
          factor?: number
          id?: string
          material_id?: string
          supplier_id?: string | null
          tenant_id?: string
          unit_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_item_aliases_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_item_aliases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_item_aliases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          default_terms_days: number
          email: string | null
          id: string
          is_active: boolean
          name: string
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          default_terms_days?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          default_terms_days?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_users: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          role_code: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          role_code?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          role_code?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          business_type: string
          config: NonNullable<Json>
          created_at: string
          current_period_end: string | null
          id: string
          is_platform_owner: boolean
          modules: string[]
          name: string
          owner_user_id: string | null
          plan: string
          slug: string
          subscription_status: string
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_type?: string
          config?: NonNullable<Json>
          created_at?: string
          current_period_end?: string | null
          id?: string
          is_platform_owner?: boolean
          modules?: string[]
          name: string
          owner_user_id?: string | null
          plan?: string
          slug: string
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          business_type?: string
          config?: NonNullable<Json>
          created_at?: string
          current_period_end?: string | null
          id?: string
          is_platform_owner?: boolean
          modules?: string[]
          name?: string
          owner_user_id?: string | null
          plan?: string
          slug?: string
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      transaction_items: {
        Row: {
          created_at: string | null
          id: string
          product_id: string | null
          quantity: number
          total_price: number
          transaction_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          product_id?: string | null
          quantity: number
          total_price: number
          transaction_id?: string | null
          unit_price: number
        }
        Update: {
          created_at?: string | null
          id?: string
          product_id?: string | null
          quantity?: number
          total_price?: number
          transaction_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "transaction_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_items_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_void_requests: {
        Row: {
          branch_id: string
          created_at: string | null
          id: string
          reason: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          rider_id: string
          status: string
          transaction_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string | null
          id?: string
          reason: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          rider_id: string
          status?: string
          transaction_id: string
          updated_at?: string | null
        }
        Update: {
          branch_id?: string
          created_at?: string | null
          id?: string
          reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          rider_id?: string
          status?: string
          transaction_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaction_void_requests_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_void_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_void_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_void_requests_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          branch_id: string | null
          created_at: string | null
          customer_id: string | null
          discount_amount: number | null
          external_id: string | null
          final_amount: number
          id: string
          is_voided: boolean | null
          location_name: string | null
          member_id: string | null
          metadata: Json | null
          notes: string | null
          payment_method: string | null
          payment_proof_url: string | null
          payment_status: string | null
          payment_verified: boolean | null
          payment_verified_at: string | null
          payment_verified_by: string | null
          points_earned: number
          rider_id: string | null
          source_id: string | null
          source_type: string | null
          status: Database["public"]["Enums"]["transaction_status"] | null
          tenant_id: string
          total_amount: number
          transaction_date: string | null
          transaction_latitude: number | null
          transaction_longitude: number | null
          transaction_number: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          xendit_invoice_id: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          discount_amount?: number | null
          external_id?: string | null
          final_amount?: number
          id?: string
          is_voided?: boolean | null
          location_name?: string | null
          member_id?: string | null
          metadata?: Json | null
          notes?: string | null
          payment_method?: string | null
          payment_proof_url?: string | null
          payment_status?: string | null
          payment_verified?: boolean | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          points_earned?: number
          rider_id?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["transaction_status"] | null
          tenant_id?: string
          total_amount?: number
          transaction_date?: string | null
          transaction_latitude?: number | null
          transaction_longitude?: number | null
          transaction_number: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          xendit_invoice_id?: string | null
        }
        Update: {
          branch_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          discount_amount?: number | null
          external_id?: string | null
          final_amount?: number
          id?: string
          is_voided?: boolean | null
          location_name?: string | null
          member_id?: string | null
          metadata?: Json | null
          notes?: string | null
          payment_method?: string | null
          payment_proof_url?: string | null
          payment_status?: string | null
          payment_verified?: boolean | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          points_earned?: number
          rider_id?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["transaction_status"] | null
          tenant_id?: string
          total_amount?: number
          transaction_date?: string | null
          transaction_latitude?: number | null
          transaction_longitude?: number | null
          transaction_number?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          xendit_invoice_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_module_permissions: {
        Row: {
          created_at: string | null
          id: string
          is_granted: boolean | null
          module_name: string
          permission_type: string
          resource_filter: Json | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_granted?: boolean | null
          module_name: string
          permission_type: string
          resource_filter?: Json | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_granted?: boolean | null
          module_name?: string
          permission_type?: string
          resource_filter?: Json | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_module_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_role_permissions: {
        Row: {
          created_at: string
          id: string
          is_granted: boolean
          module_name: string
          permission: Database["public"]["Enums"]["permission_type"]
          role_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_granted?: boolean
          module_name: string
          permission: Database["public"]["Enums"]["permission_type"]
          role_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_granted?: boolean
          module_name?: string
          permission?: Database["public"]["Enums"]["permission_type"]
          role_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          branch_id: string | null
          created_at: string
          role: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          role: string
          tenant_id: string
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          role?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_specific_permissions: {
        Row: {
          created_at: string | null
          id: string
          module_name: string
          permission: string
          resource_filter: Json | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          module_name: string
          permission: string
          resource_filter?: Json | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          module_name?: string
          permission?: string
          resource_filter?: Json | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_specific_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wip_components: {
        Row: {
          created_at: string
          id: string
          material_id: string
          quantity: number
          wip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          material_id: string
          quantity: number
          wip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          material_id?: string
          quantity?: number
          wip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wip_components_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wip_components_wip_id_fkey"
            columns: ["wip_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      geography_columns: {
        Row: {
          coord_dimension: number | null
          f_geography_column: unknown
          f_table_catalog: unknown
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      geometry_columns: {
        Row: {
          coord_dimension: number | null
          f_geometry_column: unknown
          f_table_catalog: string | null
          f_table_name: unknown
          f_table_schema: unknown
          srid: number | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Update: {
          coord_dimension?: number | null
          f_geometry_column?: unknown
          f_table_catalog?: string | null
          f_table_name?: unknown
          f_table_schema?: unknown
          srid?: number | null
          type?: string | null
        }
        Relationships: []
      }
      v_active_stock_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          alert_type: string | null
          branch_id: string | null
          branch_name: string | null
          created_at: string | null
          current_qty: number | null
          id: string | null
          is_acknowledged: boolean | null
          message: string | null
          product_id: string | null
          product_name: string | null
          resolved_at: string | null
          rider_id: string | null
          rider_name: string | null
          severity: string | null
          threshold_qty: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_pending_approvals: {
        Row: {
          branch_name: string | null
          created_at: string | null
          created_by: string | null
          created_by_name: string | null
          id: string | null
          movement_type:
            | Database["public"]["Enums"]["stock_movement_type"]
            | null
          notes: string | null
          product_name: string | null
          quantity: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string }
        Returns: undefined
      }
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown }
        Returns: unknown
      }
      _postgis_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_scripts_pgsql_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown }
        Returns: number
      }
      _postgis_stats: {
        Args: { ""?: string; att_name: string; tbl: unknown }
        Returns: string
      }
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      _st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_sortablehash: { Args: { geom: unknown }; Returns: number }
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      _st_voronoi: {
        Args: {
          clip?: unknown
          g1: unknown
          return_polygons?: boolean
          tolerance?: number
        }
        Returns: unknown
      }
      _st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      acknowledge_stock_alert: {
        Args: { alert_uuid: string; user_uuid: string }
        Returns: boolean
      }
      activate_plan_purchase: {
        Args: { _amount: number; _purchase: string }
        Returns: string
      }
      addauth: { Args: { "": string }; Returns: boolean }
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              new_dim: number
              new_srid_in: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              schema_name: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              new_dim: number
              new_srid: number
              new_type: string
              table_name: string
              use_typmod?: boolean
            }
            Returns: string
          }
      app_order_number: {
        Args: { _created: string; _id: string; _type: string }
        Returns: string
      }
      apply_order_member_voucher: {
        Args: { _code: string; _member: string; _order: string }
        Returns: number
      }
      approve_stock_adjustment: {
        Args: { approver_uuid: string; movement_uuid: string }
        Returns: boolean
      }
      approve_stock_opname: {
        Args: { approver_uuid: string; opname_uuid: string }
        Returns: boolean
      }
      award_loyalty_points: {
        Args: {
          _amount: number
          _description?: string
          _member_id: string
          _reference_id?: string
          _source: string
        }
        Returns: number
      }
      branch_belongs_to_current_tenant: {
        Args: { _branch_id: string }
        Returns: boolean
      }
      branch_in_my_tenant: { Args: { _branch: string }; Returns: boolean }
      can_access_rider_request: { Args: { _req: string }; Returns: boolean }
      can_access_rider_row: {
        Args: { _hub: string; _rider: string }
        Returns: boolean
      }
      can_approve_stock: { Args: { _branch: string }; Returns: boolean }
      can_manage_rider_stock: { Args: { _rider: string }; Returns: boolean }
      can_manage_role: {
        Args: {
          manager_role: Database["public"]["Enums"]["user_role"]
          target_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: boolean
      }
      can_receive_stock: { Args: { rider_uuid: string }; Returns: boolean }
      can_rider_view_customer: {
        Args: { customer_user_uuid: string }
        Returns: boolean
      }
      check_adjustment_approval_required: {
        Args: {
          movement_qty: number
          movement_type_param: Database["public"]["Enums"]["stock_movement_type"]
        }
        Returns: boolean
      }
      check_stock_levels: { Args: Record<PropertyKey, never>; Returns: number }
      check_user_role: {
        Args: {
          check_user_id: string
          required_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: boolean
      }
      claim_customer_access_code: {
        Args: { _code: string; _phone: string }
        Returns: Json
      }
      claim_customer_courier_booking: {
        Args: { _order: string }
        Returns: boolean
      }
      claim_voucher: { Args: { _voucher_id: string }; Returns: string }
      claim_welcome_points: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      confirm_rider_stock_receipt: {
        Args: { _movement_ids: string[] }
        Returns: number
      }
      create_accounting_journal: {
        Args: {
          _branch_id: string
          _date: string
          _description: string
          _lines: Json
          _reference: string
        }
        Returns: string
      }
      crm_can_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      crm_customer_history: {
        Args: { _customer: string }
        Returns: {
          amount: number
          at: string
          branch_name: string
          channel: string
          items: Json
          payment: string
          ref: string
        }[]
      }
      crm_customer_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          birthday: string
          branch_id: string
          branch_name: string
          created_at: string
          email: string
          gender: string
          id: string
          is_active: boolean
          last_order_at: string
          member_code: string
          name: string
          notes: string
          order_count: number
          phone: string
          points: number
          registered_by_name: string
          source_channel: string
          spent_30d: number
          total_spent: number
        }[]
      }
      crm_upsert_customer: {
        Args: { _data: Json; _id: string }
        Returns: string
      }
      current_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      customer_access_lookup: { Args: { _phone: string }; Returns: Json }
      customer_access_rate: { Args: { _scope: string }; Returns: boolean }
      customer_cancel_order: { Args: { _order: string }; Returns: undefined }
      customer_create_wheels_order: {
        Args: {
          _address: string
          _items: Json
          _lat: number
          _lng: number
          _note: string
          _rider_profile_id: string
          _scheduled_at?: string
        }
        Returns: string
      }
      customer_order_tracking: { Args: { _order: string }; Returns: Json }
      customer_store_purchases: {
        Args: Record<PropertyKey, never>
        Returns: {
          branch_name: string
          created_at: string
          id: string
          items: Json
          order_type: string
          payment_method: string
          total: number
          transaction_number: string
        }[]
      }
      decrement_rider_stock: {
        Args: { p_product_id: string; p_quantity: number; p_rider_id: string }
        Returns: {
          id: string
          stock_quantity: number
        }[]
      }
      deduct_recipe_for_transaction: {
        Args: { _transaction_id: string }
        Returns: number
      }
      disablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      downgrade_expired_trials: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | {
            Args: {
              column_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { column_name: string; table_name: string }; Returns: string }
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string
              schema_name: string
              table_name: string
            }
            Returns: string
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string }
      enablelongtransactions: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      ensure_phone_customer: { Args: { _name?: string }; Returns: string }
      ensure_pin_customer: { Args: { _name?: string }; Returns: string }
      ensure_portal_phone_customer: {
        Args: { _name?: string; _slug: string }
        Returns: string
      }
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      expire_loyalty_points: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      expire_old_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finish_customer_access: {
        Args: { _claim: string; _user: string }
        Returns: string
      }
      fulfill_rider_stock_request: {
        Args: { _hub_notes?: string; _request_id: string }
        Returns: number
      }
      fulfill_stock_reservation: {
        Args: { order_uuid: string }
        Returns: boolean
      }
      generate_member_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_opname_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      geometry: { Args: { "": string }; Returns: unknown }
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      geomfromewkt: { Args: { "": string }; Returns: unknown }
      get_assigned_rider_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_branch_assignments: {
        Args: Record<PropertyKey, never>
        Returns: {
          report_name: string
          report_user_id: string
          rider_id: string
          rider_name: string
        }[]
      }
      get_branch_stock: {
        Args: { p_branch_id: string; p_product_id: string }
        Returns: number
      }
      get_crm_message_context: { Args: { _branch_id?: string }; Returns: Json }
      get_current_user_branch: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      get_current_user_role_safe: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      get_customer_category_order: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_customer_referral_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_member_portal: { Args: { _slug: string }; Returns: Json }
      get_public_receipt: { Args: { _id: string }; Returns: Json }
      get_queue_display: { Args: { _branch_id: string }; Returns: Json }
      get_staff_emails: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          last_sign_in_at: string
          user_id: string
        }[]
      }
      get_table_guest_menu: { Args: { _branch_id: string }; Returns: Json }
      get_table_qr_info: {
        Args: { _branch_id: string; _table: string }
        Returns: {
          branch_address: string
          branch_id: string
          branch_name: string
          table_exists: boolean
          table_number: string
        }[]
      }
      get_user_level: {
        Args: { user_role_param: Database["public"]["Enums"]["user_role"] }
        Returns: number
      }
      get_user_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          app_access_type: Database["public"]["Enums"]["app_access_type"] | null
          branch_id: string | null
          created_at: string | null
          full_name: string
          id: string
          is_active: boolean | null
          last_known_lat: number | null
          last_known_lng: number | null
          location_updated_at: string | null
          phone: string | null
          photo_url: string | null
          pos_pin_hash: string | null
          role: Database["public"]["Enums"]["user_role"]
          tenant_id: string
          updated_at: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      gettransactionid: { Args: Record<PropertyKey, never>; Returns: unknown }
      has_active_shift: { Args: { rider_uuid: string }; Returns: boolean }
      has_procurement_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_role: {
        Args: { required_role: Database["public"]["Enums"]["user_role"] }
        Returns: boolean
      }
      has_user_permission: {
        Args: {
          check_user_id: string
          module_name: string
          permission_type: string
        }
        Returns: boolean
      }
      increment_inventory_stock: {
        Args: { p_product_id: string; p_quantity: number; p_rider_id: string }
        Returns: undefined
      }
      is_customer_member: { Args: { _member_id: string }; Returns: boolean }
      is_customer_user_owner: {
        Args: { customer_user_id: string }
        Returns: boolean
      }
      is_ho_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_material_manager: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_own_profile: { Args: { _pid: string }; Returns: boolean }
      is_platform_admin: { Args: { _uid: string }; Returns: boolean }
      is_rider_role: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_tenant_member: {
        Args: { _tenant: string; _uid: string }
        Returns: boolean
      }
      issue_customer_access_code: {
        Args: { _actor: string; _member: string; _ownership_confirmed: boolean }
        Returns: Json
      }
      kds_kiosk_tickets: { Args: { _token: string }; Returns: Json }
      kds_kiosk_toggle_item: {
        Args: { _done: boolean; _item_id: string; _token: string }
        Returns: undefined
      }
      kds_kiosk_update: {
        Args: { _status: string; _ticket_id: string; _token: string }
        Returns: undefined
      }
      kds_pairing_token: {
        Args: { _branch_id: string; _rotate?: boolean }
        Returns: string
      }
      list_branch_cashiers: {
        Args: { _branch_id: string }
        Returns: {
          full_name: string
          has_pin: boolean
          profile_id: string
          role: string
        }[]
      }
      longtransactionsenabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      lookup_member: {
        Args: { _code: string }
        Returns: {
          email: string
          id: string
          member_code: string
          name: string
          phone: string
          points: number
        }[]
      }
      lookup_redemption: {
        Args: { _code: string }
        Returns: {
          code: string
          discount_type: string
          discount_value: number
          id: string
          max_discount: number
          member_id: string
          member_name: string
          min_transaction: number
          product_id: string
          reward_name: string
          status: string
        }[]
      }
      manager_branch_scope: { Args: { _branch: string }; Returns: boolean }
      member_benefits: {
        Args: { _member_id: string }
        Returns: {
          code: string
          discount_type: string
          discount_value: number
          expires_at: string
          id: string
          image_url: string
          max_discount: number
          min_transaction: number
          product_id: string
          reward_name: string
          status: string
          used_at: string
        }[]
      }
      member_points_history: {
        Args: { _limit?: number; _member_id: string }
        Returns: {
          change: number
          created_at: string
          description: string
          id: string
          reference_id: string
          source: string
          status: string
        }[]
      }
      member_portal_profile: { Args: { _slug: string }; Returns: Json }
      order_transaction_references: {
        Args: { _orders: string[] }
        Returns: {
          order_id: string
          transaction_number: string
        }[]
      }
      plan_modules: { Args: { _plan: string }; Returns: string[] }
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string }
      pos_app_order_branches: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      pos_app_order_set_status: {
        Args: { _order: string; _status: string }
        Returns: boolean
      }
      pos_app_orders: {
        Args: { _branch: string }
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          id: string
          items: Json
          notes: string
          order_type: string
          payment_method: string
          status: string
          total_price: number
        }[]
      }
      pos_branch_transaction_history: {
        Args: { _branch: string; _from: string; _offset?: number; _to: string }
        Returns: {
          amount_1: number
          amount_2: number
          branch_id: string
          cash_received: number
          cashier_name: string | null
          change_amount: number
          created_at: string
          customer_id: string | null
          customer_name: string | null
          discount_bill: number
          discount_item: number
          external_order_id: string | null
          id: string
          kasir_id: string
          kitchen_status: string | null
          member_discount_amount: number
          member_id: string | null
          notes: string | null
          order_type: string
          paid_at: string | null
          parent_transaction_id: string | null
          payment_method_1: string | null
          payment_method_2: string | null
          point_earned: number
          point_redeemed: number
          queue_number: number | null
          redemption_code: string | null
          refund_total: number
          service_charge: number
          shift_id: string | null
          status: string
          subtotal: number
          table_number: string | null
          tax: number
          tenant_id: string
          total: number
          transaction_number: string
          void_at: string | null
          void_by: string | null
          void_reason: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "pos_transactions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      pos_can_handle_branch: { Args: { _branch: string }; Returns: boolean }
      pos_can_handle_order: { Args: { _order: string }; Returns: boolean }
      pos_history_items: {
        Args: { _tx: string }
        Returns: {
          category: string | null
          created_at: string
          discount_item: number
          id: string
          notes: string | null
          price: number
          product_code: string | null
          product_id: string | null
          product_name: string
          qty: number
          size: string | null
          subtotal_item: number
          transaction_id: string
          void_amount: number
          void_at: string | null
          void_by: string | null
          void_qty: number
          void_reason: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "pos_transaction_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      pos_management_orders: {
        Args: { _branch?: string; _offset?: number }
        Returns: Json
      }
      pos_paid_app_history: {
        Args: { _branch: string; _from: string; _offset?: number; _to: string }
        Returns: Json
      }
      pos_profit_loss_expenses: {
        Args: { _branch_id: string; _from: string; _to: string }
        Returns: {
          amount: number
          category: string
          movement_type: string
          source: string
        }[]
      }
      pos_quick_member: {
        Args: {
          _branch_id?: string
          _cashier_name?: string
          _name?: string
          _phone: string
        }
        Returns: {
          email: string
          id: string
          is_new: boolean
          member_code: string
          name: string
          phone: string
          points: number
        }[]
      }
      pos_record_member_sale: {
        Args: { _items: Json; _tx: Json }
        Returns: number
      }
      pos_set_product_sold_out: {
        Args: { _branch_id: string; _product_id: string; _sold_out: boolean }
        Returns: string[]
      }
      post_bank_statements: { Args: { _ids: string[] }; Returns: number }
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: number
      }
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string }
        Returns: string
      }
      postgis_extensions_upgrade: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_full_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_geos_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_revision: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_lib_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_libjson_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_liblwgeom_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libprotobuf_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_libxml_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_proj_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_build_date: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_installed: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_scripts_released: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postgis_svn_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_type_name: {
        Args: {
          coord_dimension: number
          geomname: string
          use_new_name?: boolean
        }
        Returns: string
      }
      postgis_version: { Args: Record<PropertyKey, never>; Returns: string }
      postgis_wagyu_version: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      produce_wip: {
        Args: { _batches: number; _branch_id: string; _wip_id: string }
        Returns: number
      }
      provision_tenant: {
        Args: {
          _business_type: string
          _city: string
          _company_name: string
          _menu_template: string
          _modules: string[]
          _outlet_name: string
          _phone: string
          _plan: string
        }
        Returns: string
      }
      receive_purchase_order: {
        Args: {
          _invoice_date: string
          _invoice_number: string
          _items: Json
          _po_id: string
          _terms_days: number
        }
        Returns: number
      }
      record_material_movement: {
        Args: {
          _branch_id: string
          _material_id: string
          _notes?: string
          _qty: number
          _ref_id?: string
          _ref_type?: string
          _type: string
          _unit_cost?: number
        }
        Returns: number
      }
      redeem_loyalty_reward: {
        Args: { _member_id: string; _reward_id: string }
        Returns: {
          code: string
          discount_type: string
          discount_value: number
          points_spent: number
          remaining_points: number
        }[]
      }
      redeem_referral: { Args: { _code: string }; Returns: string }
      redeem_reward: { Args: { _reward_id: string }; Returns: string }
      reject_stock_adjustment: {
        Args: { movement_uuid: string; reason: string; rejector_uuid: string }
        Returns: boolean
      }
      release_stock_reservation: {
        Args: { new_status?: string; reservation_uuid: string }
        Returns: boolean
      }
      report_can_view_branch: { Args: { _branch: string }; Returns: boolean }
      report_cashier_expenses: {
        Args: { _branch_id?: string; _from: string; _to: string }
        Returns: {
          amount: number
          branch_id: string
          category: string
        }[]
      }
      report_journal_expenses: {
        Args: { _branch_id?: string; _from: string; _to: string }
        Returns: {
          amount: number
          branch_id: string
          category: string
        }[]
      }
      reserve_stock_for_order: {
        Args: { order_uuid: string }
        Returns: boolean
      }
      reset_customer_pin: {
        Args: { _phone: string; _pin: string }
        Returns: boolean
      }
      resolve_stock_alert: { Args: { alert_uuid: string }; Returns: boolean }
      rider_complete_wheels_order:
        | { Args: { _order: string; _payment: string }; Returns: string }
        | {
            Args: { _items: Json; _order: string; _payment: string }
            Returns: string
          }
      rider_leftover_source: {
        Args: { _day: string; _rider: string }
        Returns: Json
      }
      rider_record_member_sale: {
        Args: { _code: string; _items: Json; _tx: Json }
        Returns: string
      }
      search_members: {
        Args: { _query: string }
        Returns: {
          email: string
          id: string
          member_code: string
          name: string
          phone: string
          points: number
        }[]
      }
      set_cashier_pin: {
        Args: { _pin: string; _profile_id: string }
        Returns: boolean
      }
      spend_customer_points: {
        Args: { _order_id: string; _points: number }
        Returns: number
      }
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown }
            Returns: number
          }
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number }
        Returns: string
      }
      st_asewkt: { Args: { "": string }; Returns: string }
      st_asgeojson:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | {
            Args: {
              geom_column?: string
              maxdecimaldigits?: number
              pretty_bool?: boolean
              r: Record<string, unknown>
            }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_asgml:
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
            }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
        | {
            Args: {
              geog: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown
              id?: string
              maxdecimaldigits?: number
              nprefix?: string
              options?: number
              version: number
            }
            Returns: string
          }
      st_askml:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; nprefix?: string }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string }
        Returns: string
      }
      st_asmarc21: { Args: { format?: string; geom: unknown }; Returns: string }
      st_asmvtgeom: {
        Args: {
          bounds: unknown
          buffer?: number
          clip_geom?: boolean
          extent?: number
          geom: unknown
        }
        Returns: unknown
      }
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number }
            Returns: string
          }
        | { Args: { "": string }; Returns: string }
      st_astext: { Args: { "": string }; Returns: string }
      st_astwkb:
        | {
            Args: {
              geom: unknown
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
        | {
            Args: {
              geom: unknown[]
              ids: number[]
              prec?: number
              prec_m?: number
              prec_z?: number
              with_boxes?: boolean
              with_sizes?: boolean
            }
            Returns: string
          }
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number }
        Returns: string
      }
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown }
        Returns: unknown
      }
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number }
            Returns: unknown
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number }
            Returns: unknown
          }
      st_centroid: { Args: { "": string }; Returns: unknown }
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown }
        Returns: unknown
      }
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_collect: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean
          param_geom: unknown
          param_pctconvex: number
        }
        Returns: unknown
      }
      st_contains: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_coorddim: { Args: { geometry: unknown }; Returns: number }
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_crosses: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number }
        Returns: unknown
      }
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean }
            Returns: number
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number }
            Returns: number
          }
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_dwithin: {
        Args: {
          geog1: unknown
          geog2: unknown
          tolerance: number
          use_spheroid?: boolean
        }
        Returns: boolean
      }
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number }
            Returns: unknown
          }
        | {
            Args: {
              dm?: number
              dx: number
              dy: number
              dz?: number
              geom: unknown
            }
            Returns: unknown
          }
      st_force3d: { Args: { geom: unknown; zvalue?: number }; Returns: unknown }
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number }
        Returns: unknown
      }
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number }
        Returns: unknown
      }
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number }
        Returns: unknown
      }
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number }
            Returns: unknown
          }
      st_geogfromtext: { Args: { "": string }; Returns: unknown }
      st_geographyfromtext: { Args: { "": string }; Returns: unknown }
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string }
      st_geomcollfromtext: { Args: { "": string }; Returns: unknown }
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean
          g: unknown
          max_iter?: number
          tolerance?: number
        }
        Returns: unknown
      }
      st_geometryfromtext: { Args: { "": string }; Returns: unknown }
      st_geomfromewkt: { Args: { "": string }; Returns: unknown }
      st_geomfromgeojson:
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": Json }; Returns: unknown }
        | { Args: { "": string }; Returns: unknown }
      st_geomfromgml: { Args: { "": string }; Returns: unknown }
      st_geomfromkml: { Args: { "": string }; Returns: unknown }
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown }
      st_geomfromtext: { Args: { "": string }; Returns: unknown }
      st_gmltosql: { Args: { "": string }; Returns: unknown }
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean }
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_hexagon: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_hexagongrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown }
        Returns: number
      }
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown }
        Returns: Database["public"]["CompositeTypes"]["valid_detail"]
        SetofOptions: {
          from: "*"
          to: "valid_detail"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { "": string }; Returns: number }
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown }
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown }
        Returns: number
      }
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string }
        Returns: unknown
      }
      st_linefromtext: { Args: { "": string }; Returns: unknown }
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown }
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number }
        Returns: unknown
      }
      st_locatebetween: {
        Args: {
          frommeasure: number
          geometry: unknown
          leftrightoffset?: number
          tomeasure: number
        }
        Returns: unknown
      }
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number }
        Returns: unknown
      }
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_makevalid: {
        Args: { geom: unknown; params: string }
        Returns: unknown
      }
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: number
      }
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number }
        Returns: unknown
      }
      st_mlinefromtext: { Args: { "": string }; Returns: unknown }
      st_mpointfromtext: { Args: { "": string }; Returns: unknown }
      st_mpolyfromtext: { Args: { "": string }; Returns: unknown }
      st_multilinestringfromtext: { Args: { "": string }; Returns: unknown }
      st_multipointfromtext: { Args: { "": string }; Returns: unknown }
      st_multipolygonfromtext: { Args: { "": string }; Returns: unknown }
      st_node: { Args: { g: unknown }; Returns: unknown }
      st_normalize: { Args: { geom: unknown }; Returns: unknown }
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string }
        Returns: unknown
      }
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: boolean
      }
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean }
        Returns: number
      }
      st_pointfromtext: { Args: { "": string }; Returns: unknown }
      st_pointm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
        }
        Returns: unknown
      }
      st_pointz: {
        Args: {
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_pointzm: {
        Args: {
          mcoordinate: number
          srid?: number
          xcoordinate: number
          ycoordinate: number
          zcoordinate: number
        }
        Returns: unknown
      }
      st_polyfromtext: { Args: { "": string }; Returns: unknown }
      st_polygonfromtext: { Args: { "": string }; Returns: unknown }
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown }
        Returns: unknown
      }
      st_quantizecoordinates: {
        Args: {
          g: unknown
          prec_m?: number
          prec_x: number
          prec_y?: number
          prec_z?: number
        }
        Returns: unknown
      }
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number }
        Returns: unknown
      }
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string }
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number }
        Returns: unknown
      }
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number }
        Returns: unknown
      }
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown }
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number }
        Returns: unknown
      }
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
      st_square: {
        Args: { cell_i: number; cell_j: number; origin?: unknown; size: number }
        Returns: unknown
      }
      st_squaregrid: {
        Args: { bounds: unknown; size: number }
        Returns: Record<string, unknown>[]
      }
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number }
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number }
        Returns: unknown[]
      }
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown }
        Returns: unknown
      }
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number }
        Returns: unknown
      }
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown }
        Returns: unknown
      }
      st_tileenvelope: {
        Args: {
          bounds?: unknown
          margin?: number
          x: number
          y: number
          zoom: number
        }
        Returns: unknown
      }
      st_touches: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string }
            Returns: unknown
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number }
            Returns: unknown
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown }
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown }
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number }
            Returns: unknown
          }
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number }
        Returns: unknown
      }
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean }
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown }
      st_wkttosql: { Args: { "": string }; Returns: unknown }
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number }
        Returns: unknown
      }
      staff_can_search_members: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      staff_claim_courier_recovery: {
        Args: {
          _actor: string
          _confirm_not_delivered: boolean
          _courier: string
          _name: string
          _order: string
          _service: string
        }
        Returns: Json
      }
      submit_customer_qris_proof: { Args: { _order: string }; Returns: boolean }
      submit_table_guest_order: {
        Args: {
          _branch_id: string
          _items: Json
          _name: string
          _phone: string
          _request_id: string
          _table: string
        }
        Returns: Json
      }
      subscribe_free_plan: { Args: { _plan: string }; Returns: string }
      sync_accounting_auto: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      sync_accounting_inventory: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      tv_pair: { Args: { _code: string }; Returns: string }
      tv_pairing_code: {
        Args: { _branch_id: string; _rotate?: boolean }
        Returns: string
      }
      unlockrows: { Args: { "": string }; Returns: number }
      updategeometrysrid: {
        Args: {
          catalogn_name: string
          column_name: string
          new_srid_in: number
          schema_name: string
          table_name: string
        }
        Returns: string
      }
      upsert_bh_report_assignment: {
        Args: { _report_user_id: string; _rider_profile_id: string }
        Returns: undefined
      }
      use_redemption: {
        Args: {
          _amount: number
          _channel: string
          _code: string
          _reference?: string
        }
        Returns: number
      }
      verify_cashier_pin: {
        Args: { _branch_id: string; _pin: string }
        Returns: {
          full_name: string
          profile_id: string
        }[]
      }
      void_pos_transaction: {
        Args: { _reason: string; _tx: string }
        Returns: undefined
      }
      void_pos_transaction_items: {
        Args: { _lines: Json; _reason: string; _tx: string }
        Returns: number
      }
    }
    Enums: {
      app_access_type: "web_backoffice" | "pos_app" | "rider_app"
      permission_type:
        | "view"
        | "insert"
        | "update"
        | "delete"
        | "approve"
        | "release"
      stock_movement_type: "in" | "out" | "transfer" | "adjustment" | "return"
      transaction_status: "pending" | "completed" | "cancelled" | "returned"
      user_role:
        | "ho_admin"
        | "branch_manager"
        | "rider"
        | "finance"
        | "customer"
        | "ho_owner"
        | "ho_staff"
        | "bh_staff"
        | "bh_kasir"
        | "bh_rider"
        | "bh_report"
        | "sb_branch_manager"
        | "sb_kasir"
        | "sb_rider"
        | "sb_report"
        | "1_HO_Admin"
        | "1_HO_Owner"
        | "1_HO_Staff"
        | "2_Hub_Branch_Manager"
        | "2_Hub_Staff"
        | "2_Hub_Kasir"
        | "2_Hub_Rider"
        | "3_SB_Branch_Manager"
        | "3_SB_Staff"
        | "3_SB_Kasir"
        | "3_SB_Rider"
    }
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null
        geom: unknown
      }
      valid_detail: {
        valid: boolean | null
        reason: string | null
        location: unknown
      }
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_access_type: ["web_backoffice", "pos_app", "rider_app"],
      permission_type: [
        "view",
        "insert",
        "update",
        "delete",
        "approve",
        "release",
      ],
      stock_movement_type: ["in", "out", "transfer", "adjustment", "return"],
      transaction_status: ["pending", "completed", "cancelled", "returned"],
      user_role: [
        "ho_admin",
        "branch_manager",
        "rider",
        "finance",
        "customer",
        "ho_owner",
        "ho_staff",
        "bh_staff",
        "bh_kasir",
        "bh_rider",
        "bh_report",
        "sb_branch_manager",
        "sb_kasir",
        "sb_rider",
        "sb_report",
        "1_HO_Admin",
        "1_HO_Owner",
        "1_HO_Staff",
        "2_Hub_Branch_Manager",
        "2_Hub_Staff",
        "2_Hub_Kasir",
        "2_Hub_Rider",
        "3_SB_Branch_Manager",
        "3_SB_Staff",
        "3_SB_Kasir",
        "3_SB_Rider",
      ],
    },
  },
} as const
