import type { Member } from '../lib/types'
import './Avatar.css'

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

interface AvatarProps {
  member: Pick<Member, 'name' | 'color'>
  size?: 'sm' | 'md' | 'lg'
  /** Hide from assistive tech when the name is already announced nearby. */
  decorative?: boolean
}

export function Avatar({ member, size = 'md', decorative = false }: AvatarProps) {
  return (
    <span
      className={`avatar avatar--${size}`}
      style={{ background: member.color }}
      title={decorative ? undefined : member.name}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : member.name}
    >
      {initials(member.name)}
    </span>
  )
}

export function AvatarStack({
  members,
  max = 3,
  size = 'sm',
}: {
  members: Member[]
  max?: number
  size?: 'sm' | 'md'
}) {
  const shown = members.slice(0, max)
  const extra = members.length - shown.length
  return (
    <span className={`avatar-stack avatar-stack--${size}`}>
      {shown.map((m) => (
        <Avatar key={m.id} member={m} size={size} decorative />
      ))}
      {extra > 0 && <span className={`avatar avatar--${size} avatar--more`}>+{extra}</span>}
    </span>
  )
}
