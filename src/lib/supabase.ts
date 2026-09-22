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

interface OAuthResult {
  data: {
    provider?: string
    url?: string | null
  }
  error: SupabaseErrorLike | null
}

interface RpcResult {
  data: unknown
  error: SupabaseErrorLike | null
}

interface MfaFactorLike {
  id: string
  status?: string
  factor_type?: string
  friendly_name?: string
}

interface MfaResult<T> {
  data: T
  error: SupabaseErrorLike | null
}

export interface SupabaseClientLike {
  auth: {
    getSession: () => Promise<SessionResult>
    onAuthStateChange: (
      callback: (event: string, session: AppSession | null) => void,
    ) => { data: { subscription: { unsubscribe: () => void } } }
    signInWithPassword: (credentials: { email: string; password: string }) => Promise<AuthResult>
    signInWithOAuth: (credentials: {
      provider: 'google'
      options?: { redirectTo?: string }
    }) => Promise<OAuthResult>
    signUp: (credentials: {
      email: string
      password: string
      options?: { data?: Record<string, unknown> }
    }) => Promise<AuthResult>
    updateUser: (attributes: { phone: string }) => Promise<AuthResult>
    verifyOtp: (params: { phone: string; token: string; type: 'phone_change' }) => Promise<AuthResult>
    getUser: () => Promise<{ data: { user: AppUser | null }; error: SupabaseErrorLike | null }>
    mfa: {
      listFactors: () => Promise<MfaResult<{ all?: MfaFactorLike[]; totp?: MfaFactorLike[] }>>
      getAuthenticatorAssuranceLevel: () => Promise<MfaResult<{
        currentLevel?: 'aal1' | 'aal2' | null
        nextLevel?: 'aal1' | 'aal2' | null
      }>>
      enroll: (params: {
        factorType: 'totp'
        friendlyName: 'ShiftHuế Admin'
      }) => Promise<MfaResult<{
        id: string
        type?: string
        friendly_name?: string
        status?: string
        totp?: { qr_code?: string; secret?: string; uri?: string }
      }>>
      challenge: (params: { factorId: string }) => Promise<MfaResult<{ id: string }>>
      verify: (params: {
        factorId: string
        challengeId: string
        code: string
      }) => Promise<MfaResult<unknown>>
    }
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
      getPublicUrl: (path: string) => { data: { publicUrl: string } }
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
      flowType: 'pkce',
    },
  })

  return client
}
