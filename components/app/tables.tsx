'use client'

import { useRouter } from 'next/navigation'
import { DataTable } from '@/components/spectrumui/data-table'
import { StatusBadge } from '@/components/spectrumui/status-badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import type { MessageRow, StudentRow } from '@/lib/labels'
import { CHANNELS, STAGES, STATUS } from '@/lib/labels'

const nothing = (title: string, text: string) => (
  <Empty><EmptyHeader><EmptyTitle>{title}</EmptyTitle><EmptyDescription>{text}</EmptyDescription></EmptyHeader></Empty>
)

export function StudentsTable({ data }: { data: StudentRow[] }) {
  const router = useRouter()
  return (
    <DataTable
      data={data} rowId={(s) => s.id} rowLabel={(s) => s.name} caption="Every student, their stage and how long they have been in it"
      searchable searchPlaceholder="Search students or parents" searchText={(s) => `${s.name} ${s.parent} ${s.cro}`}
      quickFilter={{ columnId: 'stage', label: 'Filter by stage', allLabel: 'All', getValue: (s) => s.stage, options: Object.entries(STAGES).map(([value, label]) => ({ value, label })) }}
      defaultSort={{ columnId: 'waited', direction: 'desc' }} pageSize={25} onRowClick={(s) => router.push(`/admin/students/${s.id}`)} clipboard={false}
      emptyState={nothing('No students here', 'Grant a free trial, or wait for the first payment.')}
      columns={[
        { id: 'name', header: 'Student', sortable: true, value: (s) => s.name, cell: (s) => (
          <span className="flex flex-col"><a href={`/admin/students/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">{s.name}</a><span className="text-xs text-muted-foreground">{s.parent}</span></span>
        ) },
        { id: 'stage', header: 'Stage', sortable: true, value: (s) => STAGES[s.stage], cell: (s) => (
          <StatusBadge tone={s.paused ? 'off' : s.stuck ? 'warn' : s.stage === 'active' ? 'good' : 'wait'}>{STAGES[s.stage]}{s.paused && ' (paused)'}</StatusBadge>
        ) },
        { id: 'waited', header: 'In this stage', sortable: true, numeric: true, value: (s) => s.waitedMs, cell: (s) => s.waited },
        { id: 'source', header: 'Came from', sortable: true, hideBelow: 'md' },
        { id: 'cro', header: 'CRO', sortable: true, hideBelow: 'md' },
      ]}
    />
  )
}

const VIA: Record<string, string> = { accepted: 'sent', delivered: 'delivered', failed: 'failed', unknown: 'not sure', started: 'sending' }
export const Attempts = ({ list }: { list: MessageRow['attempts'] }) => (
  <ol className="flex flex-col gap-1 text-xs text-muted-foreground">
    {list.map((a, i) => <li key={i}>{CHANNELS[a.channel]}: {VIA[a.status]}{a.error && ` (${a.error})`}</li>)}
  </ol>
)

export function Outbox({ data }: { data: MessageRow[] }) {
  return (
    <DataTable
      data={data} rowId={(m) => String(m.id)} rowLabel={(m) => `${m.label} to ${m.role}`} caption="Every message that was sent or is planned"
      searchable searchPlaceholder="Search messages" searchText={(m) => `${m.student} ${m.label} ${m.to} ${m.body ?? ''}`} clipboard={false} pageSize={20}
      quickFilter={{ columnId: 'status', label: 'Filter by status', allLabel: 'All', getValue: (m) => m.status, options: ['delivered', 'pending', 'failed', 'unknown'].map((value) => ({ value, label: STATUS[value].label })) }}
      emptyState={nothing('No messages here', 'Make a test payment, then look again.')}
      renderDetail={(m) => (
        <div className="flex flex-col gap-3 py-2">
          {m.body ? <MessageBody message={m} /> : <p className="text-sm text-muted-foreground">The text is written when the message goes out.</p>}
          <Attempts list={m.attempts} />
        </div>
      )}
      columns={[
        { id: 'to', header: 'To', value: (m) => m.role, cell: (m) => <span className="flex flex-col"><span className="font-medium">{m.role}</span><span className="text-xs text-muted-foreground">{m.to || m.student}</span></span> },
        { id: 'status', header: 'Status', value: (m) => m.status, cell: (m) => <StatusBadge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</StatusBadge> },
        { id: 'label', header: 'Message', cell: (m) => <span className="flex flex-col"><span>{m.label}</span><span className="text-xs text-muted-foreground">{m.student}</span></span> },
        { id: 'channel', header: 'Channel', hideBelow: 'md' },
        { id: 'at', header: 'Time (IST)', numeric: true, value: (m) => m.atMs, cell: (m) => m.at },
      ]}
    />
  )
}

/** Links in a message work, so a reviewer can open the parent form and the student app from here. */
export const MessageBody = ({ message: m }: { message: MessageRow }) => (
  <div className="w-full max-w-prose rounded-2xl bg-muted p-4 text-sm">
    {m.channel === 'Email' && <p className="mb-1 font-medium">{m.subject}</p>}
    <p className="break-words whitespace-pre-line">
      {m.body?.split(/(https?:\/\/\S+)/).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all text-primary underline underline-offset-4 dark:text-ring">{part}</a> : part)}
    </p>
  </div>
)
