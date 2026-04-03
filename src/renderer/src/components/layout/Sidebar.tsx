import React from 'react'
import {
  LayoutList,
  Search,
  Server,
  Star,
  Settings,
  ChevronRight
} from 'lucide-react'
import { useUIStore } from '../../store/ui'
import { useProfileStore } from '../../store/profiles'
import { useRuntimeStore } from '../../store/runtime'

export function Sidebar() {
  const { sidebarSection, setSidebarSection, setSettingsOpen } = useUIStore()
  const profiles = useProfileStore((s) => s.profiles)
  const selectedId = useProfileStore((s) => s.selectedId)
  const select = useProfileStore((s) => s.select)
  const runtimeState = useRuntimeStore((s) => s.state)

  const favorites = profiles.filter((p) => p.isFavorite)
  const recents = profiles.slice(0, 5)

  return (
    <div
      className="flex flex-col h-full overflow-hidden"
      style={{
        width: 256,
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-subtle)',
        flexShrink: 0
      }}
    >
      {/* Nav sections */}
      <div className="flex flex-col gap-0 pt-2">
        <NavSection
          icon={<LayoutList size={14} />}
          label="Profiles"
          active={sidebarSection === 'profiles'}
          onClick={() => setSidebarSection('profiles')}
          badge={profiles.length > 0 ? String(profiles.length) : undefined}
        />
        <NavSection
          icon={<Search size={14} />}
          label="HF Search"
          active={sidebarSection === 'hf-search'}
          onClick={() => setSidebarSection('hf-search')}
        />
        <NavSection
          icon={<Server size={14} />}
          label="Engines"
          active={sidebarSection === 'engines'}
          onClick={() => setSidebarSection('engines')}
        />
      </div>

      <div className="divider mt-2" />

      {/* Content area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-2">
        {sidebarSection === 'profiles' && (
          <ProfileList
            profiles={profiles}
            selectedId={selectedId}
            onSelect={select}
            runtimeProfileId={runtimeState.profileId}
          />
        )}
        {sidebarSection === 'hf-search' && (
          <div className="px-3 py-2">
            <p className="section-label mb-2">Hugging Face</p>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Search models in the main panel →
            </p>
          </div>
        )}
        {sidebarSection === 'engines' && (
          <EngineList />
        )}
      </div>

      <div className="divider" />

      {/* Settings */}
      <button
        className="nav-item"
        onClick={() => setSettingsOpen(true)}
        style={{ padding: '11px 16px' }}
      >
        <Settings size={13} style={{ color: 'var(--text-label)' }} />
        <span>Settings</span>
      </button>
    </div>
  )
}

function NavSection({
  icon,
  label,
  active,
  onClick,
  badge
}: {
  icon: React.ReactNode
  label: string
  active: boolean
  onClick(): void
  badge?: string
}) {
  return (
    <button className={`nav-item w-full text-left ${active ? 'active' : ''}`} onClick={onClick}>
      <span style={{ color: active ? 'var(--accent-green)' : 'var(--text-label)' }}>{icon}</span>
      <span className="flex-1">{label}</span>
      {badge && (
        <span
          className="text-display text-2xs px-1.5 py-0.5 rounded"
          style={{
            background: 'rgba(0,184,118,0.1)',
            color: 'var(--accent-green)',
            border: '1px solid var(--border-green)'
          }}
        >
          {badge}
        </span>
      )}
    </button>
  )
}

function ProfileList({
  profiles,
  selectedId,
  onSelect,
  runtimeProfileId
}: {
  profiles: import('../../../../shared/types').Profile[]
  selectedId: string | null
  onSelect(id: string): void
  runtimeProfileId: string | null
}) {
  const favorites = profiles.filter((p) => p.isFavorite)
  const all = profiles

  if (profiles.length === 0) {
    return (
      <div className="px-3 py-4 text-center">
        <p className="section-label mb-2">No profiles</p>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Create a profile to get started
        </p>
      </div>
    )
  }

  return (
    <div>
      {favorites.length > 0 && (
        <>
          <div className="px-3 pt-2 pb-1 flex items-center gap-1.5">
            <Star size={10} style={{ color: 'var(--accent-gold)' }} />
            <span className="section-label" style={{ color: 'var(--accent-gold)', fontSize: '11px' }}>FAVORITES</span>
          </div>
          {favorites.map((p) => (
            <ProfileItem
              key={p.id}
              profile={p}
              selected={selectedId === p.id}
              running={runtimeProfileId === p.id}
              onSelect={onSelect}
            />
          ))}
          <div className="px-3 pt-3 pb-1">
            <span className="section-label" style={{ fontSize: '11px' }}>ALL PROFILES</span>
          </div>
        </>
      )}
      {all.map((p) => (
        <ProfileItem
          key={p.id}
          profile={p}
          selected={selectedId === p.id}
          running={runtimeProfileId === p.id}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

function ProfileItem({
  profile,
  selected,
  running,
  onSelect
}: {
  profile: import('../../../../shared/types').Profile
  selected: boolean
  running: boolean
  onSelect(id: string): void
}) {
  const engineColors: Record<string, string> = {
    tensorrt: '#76B900',
    vllm: 'var(--accent-teal)',
    sglang: 'var(--accent-gold)'
  }

  return (
    <button
      className={`nav-item w-full text-left ${selected ? 'active' : ''}`}
      onClick={() => onSelect(profile.id)}
    >
      <span
        className="status-dot flex-shrink-0"
        style={{
          background: running ? 'var(--accent-green)' : 'transparent',
          border: running ? 'none' : `1px solid ${engineColors[profile.targetEngine] ?? 'var(--border-default)'}`,
          boxShadow: running ? '0 0 6px rgba(0,184,118,0.6)' : 'none'
        }}
      />
      <span className="flex-1 truncate text-xs">{profile.name}</span>
      <span
        className="text-2xs flex-shrink-0"
        style={{ color: engineColors[profile.targetEngine], opacity: 0.7 }}
      >
        {profile.targetEngine === 'tensorrt' ? 'TRT' : profile.targetEngine.toUpperCase()}
      </span>
    </button>
  )
}

function EngineList() {
  const availability = useRuntimeStore((s) => s.engineAvailability)

  const engines = [
    { id: 'vllm', name: 'vLLM', color: 'var(--accent-teal)' },
    { id: 'sglang', name: 'SGLang', color: 'var(--accent-gold)' },
    { id: 'tensorrt', name: 'TensorRT-LLM', color: '#76B900' }
  ]

  return (
    <div className="px-3 py-2">
      <p className="section-label mb-3">Engine Status</p>
      <div className="flex flex-col gap-2">
        {engines.map((e) => {
          const av = availability.find((a) => a.engine === e.id)
          return (
            <div
              key={e.id}
              className="card p-3 flex items-center gap-2.5"
            >
              <span
                className="status-dot"
                style={{
                  background: av?.available ? e.color : 'var(--text-muted)',
                  boxShadow: av?.available ? `0 0 6px ${e.color}88` : 'none'
                }}
              />
              <span className="flex-1 text-display text-xs" style={{ color: e.color }}>{e.name}</span>
              <span className="text-2xs" style={{ color: 'var(--text-label)' }}>
                {av?.available ? (av.imageAvailable ? 'READY' : 'DOCKER') : 'N/A'}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
