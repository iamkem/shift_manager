export interface SupabaseErrorLike {
  message: string
  code?: string
}

export interface AppUser {
  id: string
  email?: string
  phone?: string
  phone_confirmed_at?: string
  user_metadata?: Record<string, unknown>
}

export interface AppSession {
  user: AppUser
}

interface AuthResult {
  data: {
    session: AppSession | null
    user?: AppUser | null
  }
  error: SupabaseErrorLike | null
}

interface SessionResult {
  data: { session: AppSession | null }
  error: SupabaseErrorLike | null
}

interface RpcResult {
  data: unknown
  error: SupabaseErrorLike | null
}

export interface SupabaseClientLike {
  auth: {
    getSession: () => Promise<SessionResult>
    onAuthStateChange: (
      callback: (event: string, session: AppSession | null) => void,
    ) => { data: { subscription: { unsubscribe: () => void } } }
    signInWithPassword: (credentials: { email: string; password: string }) => Promise<AuthResult>
    signUp: (credentials: {
      email: string
      password: string
      options?: { data?: Record<string, unknown> }
    }) => Promise<AuthResult>
    updateUser: (attributes: { phone: string }) => Promise<AuthResult>
    verifyOtp: (params: { phone: string; token: string; type: 'phone_change' }) => Promise<AuthResult>
    getUser: () => Promise<{ data: { user: AppUser | null }; error: SupabaseErrorLike | null }>
    signOut: () => Promise<{ error: SupabaseErrorLike | null }>
  }
  rpc: (name: string, args?: Record<string, unknown>) => Promise<RpcResult>
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        file: File,
        options?: { contentType?: string; upsert?: boolean },
      ) => Promise<{ data: unknown; error: SupabaseErrorLike | null }>
      remove: (paths: string[]) => Promise<{ data: unknown; error: SupabaseErrorLike | null }>
      createSignedUrl: (
        path: string,
        expiresIn: number,
      ) => Promise<{ data: { signedUrl?: string } | null; error: SupabaseErrorLike | null }>
    }
  }
}

interface SupabaseGlobal {
  createClient: (url: string, key: string, options?: Record<string, unknown>) => SupabaseClientLike
}

let client: SupabaseClientLike | null = null

export function getSupabaseClient() {
  if (client) return client

  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  const supabaseGlobal = (globalThis as typeof globalThis & { supabase?: SupabaseGlobal }).supabase

  if (!url || !anonKey) {
    throw new Error('SUPABASE_ENV_MISSING')
  }

  if (!supabaseGlobal) {
    throw new Error('SUPABASE_SDK_UNAVAILABLE')
  }

  client = supabaseGlobal.createClient(url, anonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  })

  return client
}
