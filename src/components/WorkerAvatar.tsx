interface WorkerAvatarProps {
  displayName: string
  signedUrl?: string | null
  className?: string
}

export function WorkerAvatar({ displayName, signedUrl, className }: WorkerAvatarProps) {
  const initial = displayName.trim().charAt(0).toUpperCase() || 'S'
  const classes = className ? `worker-avatar ${className}` : 'worker-avatar'

  return (
    <span className={classes} aria-hidden="true">
      {signedUrl ? <img src={signedUrl} alt="" /> : <span>{initial}</span>}
    </span>
  )
}
