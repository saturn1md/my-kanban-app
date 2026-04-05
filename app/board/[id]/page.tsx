'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  DndContext, DragEndEvent, DragOverEvent, DragOverlay, DragStartEvent,
  PointerSensor, closestCorners, useSensor, useSensors, useDroppable,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

// ─── Types ──────────────────────────────────────────────────
interface Card {
  id: string
  title: string
  description: string | null
  assignee: string | null
  due_date: string | null
  position: number
}

interface Column {
  id: string
  name: string
  position: number
  cards: Card[]
}

// ─── Constants ──────────────────────────────────────────────
const COL_COLORS = [
  { bg: 'bg-violet-100', header: 'bg-violet-200', badge: 'bg-violet-300 text-violet-700' },
  { bg: 'bg-amber-100',  header: 'bg-amber-200',  badge: 'bg-amber-300 text-amber-700'  },
  { bg: 'bg-emerald-100',header: 'bg-emerald-200',badge: 'bg-emerald-300 text-emerald-700'},
  { bg: 'bg-sky-100',    header: 'bg-sky-200',    badge: 'bg-sky-300 text-sky-700'      },
]

function colColor(idx: number) {
  return COL_COLORS[idx % COL_COLORS.length]
}

// ─── Due date helpers ────────────────────────────────────────
function dueDateInfo(due_date: string | null) {
  if (!due_date) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const due = new Date(due_date)
  const diff = Math.floor((due.getTime() - today.getTime()) / 86400000)
  const label = due.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
  if (diff < 0)  return { label: `${label} 마감`, cls: 'text-red-500 font-medium' }
  if (diff <= 2) return { label: `D-${diff === 0 ? 'day' : diff}`, cls: 'text-red-500 font-medium' }
  return { label, cls: 'text-gray-400' }
}

// ─── CardModal ───────────────────────────────────────────────
function CardModal({
  card,
  onClose,
  onSave,
}: {
  card: Card
  onClose: () => void
  onSave: (updated: Partial<Card>) => void
}) {
  const [title, setTitle] = useState(card.title)
  const [description, setDescription] = useState(card.description ?? '')
  const [assignee, setAssignee] = useState(card.assignee ?? '')
  const [dueDate, setDueDate] = useState(card.due_date ?? '')

  function handleSave() {
    onSave({ title: title.trim() || card.title, description: description || null, assignee: assignee || null, due_date: dueDate || null })
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-gray-900">카드 상세</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">제목</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">설명</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="설명을 입력하세요..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">담당자</label>
              <input
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="이름 입력"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">마감일</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-2 justify-end mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">취소</button>
          <button onClick={handleSave} className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">저장</button>
        </div>
      </div>
    </div>
  )
}

// ─── SortableCard ────────────────────────────────────────────
function SortableCard({
  card,
  onDelete,
  onOpen,
}: {
  card: Card
  onDelete: (id: string) => void
  onOpen: (card: Card) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: card.id })
  const due = dueDateInfo(card.due_date)

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      className="bg-white rounded-lg shadow-sm px-3 py-2.5 flex gap-2 group"
    >
      {/* Drag handle */}
      <div
        className="text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing pt-0.5 flex-shrink-0 text-xs select-none"
        {...attributes}
        {...listeners}
      >
        ⠿
      </div>

      {/* Content (clickable) */}
      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onOpen(card)}>
        <p className="text-sm text-gray-800 leading-snug">{card.title}</p>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          {card.assignee && (
            <span className="text-xs text-gray-400 flex items-center gap-0.5">
              <span>👤</span>{card.assignee}
            </span>
          )}
          {due && (
            <span className={`text-xs flex items-center gap-0.5 ${due.cls}`}>
              <span>📅</span>{due.label}
            </span>
          )}
        </div>
      </div>

      {/* Delete */}
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onDelete(card.id) }}
        className="text-gray-300 hover:text-red-500 transition-colors p-0.5 rounded flex-shrink-0 opacity-0 group-hover:opacity-100 mt-0.5"
        title="카드 삭제"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}

// ─── DroppableColumn ─────────────────────────────────────────
function DroppableColumn({
  col, colIdx, addingColId, newCardTitle, setNewCardTitle, setAddingColId, onAddCard, onDeleteCard, onOpenCard,
}: {
  col: Column; colIdx: number
  addingColId: string | null; newCardTitle: string
  setNewCardTitle: (v: string) => void; setAddingColId: (v: string | null) => void
  onAddCard: (colId: string) => void; onDeleteCard: (cardId: string, colId: string) => void
  onOpenCard: (card: Card) => void
}) {
  const { setNodeRef } = useDroppable({ id: col.id })
  const color = colColor(colIdx)

  return (
    <div className={`w-72 ${color.bg} rounded-xl flex flex-col`}>
      <div className={`flex items-center justify-between px-4 pt-4 pb-2 rounded-t-xl ${color.header}`}>
        <h2 className="font-semibold text-gray-700 text-sm">{col.name}</h2>
        <span className={`text-xs rounded-full px-2 py-0.5 ${color.badge}`}>{col.cards.length}</span>
      </div>

      <div ref={setNodeRef} className="flex flex-col gap-2 px-3 py-3 min-h-12 flex-1">
        <SortableContext items={col.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {col.cards.map((card) => (
            <SortableCard key={card.id} card={card} onDelete={(id) => onDeleteCard(id, col.id)} onOpen={onOpenCard} />
          ))}
        </SortableContext>
      </div>

      <div className="px-3 pb-3">
        {addingColId === col.id ? (
          <div className="bg-white rounded-lg shadow-sm p-2">
            <input
              type="text" placeholder="카드 제목 입력..."
              value={newCardTitle} onChange={(e) => setNewCardTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); onAddCard(col.id) }
                if (e.key === 'Escape') { setAddingColId(null); setNewCardTitle('') }
              }}
              autoFocus
              className="w-full text-sm px-2 py-1.5 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2"
            />
            <div className="flex gap-1">
              <button onClick={() => onAddCard(col.id)} disabled={!newCardTitle.trim()}
                className="text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-3 py-1 rounded transition-colors">
                추가
              </button>
              <button onClick={() => { setAddingColId(null); setNewCardTitle('') }}
                className="text-xs text-gray-500 hover:bg-gray-100 px-2 py-1 rounded transition-colors">
                취소
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => { setAddingColId(col.id); setNewCardTitle('') }}
            className="w-full flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 hover:bg-black/5 px-3 py-2 rounded-lg transition-colors">
            <span className="text-base leading-none">+</span>카드 추가
          </button>
        )}
      </div>
    </div>
  )
}

// ─── BoardPage ───────────────────────────────────────────────
export default function BoardPage() {
  const params = useParams()
  const boardId = params.id as string

  const [boardName, setBoardName] = useState('')
  const [columns, setColumns] = useState<Column[]>([])
  const [loading, setLoading] = useState(true)
  const [addingColId, setAddingColId] = useState<string | null>(null)
  const [newCardTitle, setNewCardTitle] = useState('')
  const [activeCard, setActiveCard] = useState<Card | null>(null)
  const [modalCard, setModalCard] = useState<Card | null>(null)
  const addingRef = useRef(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  )

  useEffect(() => { fetchBoard() }, [boardId])

  async function fetchBoard() {
    setLoading(true)
    const { data: board } = await supabase.from('boards').select('name').eq('id', boardId).single()
    if (board) setBoardName(board.name)

    const { data: cols } = await supabase.from('columns').select('id, name, position').eq('board_id', boardId).order('position')
    const colIds = (cols ?? []).map((c) => c.id)
    const { data: cards } = colIds.length
      ? await supabase.from('cards').select('id, title, description, assignee, due_date, position, column_id').in('column_id', colIds).order('position')
      : { data: [] }

    if (cols) {
      setColumns(cols.map((col) => ({
        ...col,
        cards: (cards ?? [])
          .filter((c) => c.column_id === col.id)
          .map(({ id, title, description, assignee, due_date, position }) => ({ id, title, description, assignee, due_date, position })),
      })))
    }
    setLoading(false)
  }

  function handleDragStart(event: DragStartEvent) {
    const card = columns.flatMap((c) => c.cards).find((c) => c.id === event.active.id)
    if (card) setActiveCard(card)
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event
    if (!over) return
    const activeId = active.id as string
    const overId = over.id as string
    if (activeId === overId) return

    const fromCol = columns.find((c) => c.cards.some((card) => card.id === activeId))
    const toCol = columns.find((c) => c.id === overId) || columns.find((c) => c.cards.some((card) => card.id === overId))
    if (!fromCol || !toCol || fromCol.id === toCol.id) return

    setColumns((prev) => {
      const next = prev.map((col) => ({ ...col, cards: [...col.cards] }))
      const fromC = next.find((c) => c.id === fromCol.id)!
      const toC = next.find((c) => c.id === toCol.id)!
      const card = fromC.cards.find((c) => c.id === activeId)!
      fromC.cards = fromC.cards.filter((c) => c.id !== activeId)
      toC.cards.push(card)
      return next
    })
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    setActiveCard(null)
    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string
    const col = columns.find((c) => c.cards.some((card) => card.id === activeId))
    if (!col) return

    if (col.cards.some((c) => c.id === overId) && activeId !== overId) {
      const oldIdx = col.cards.findIndex((c) => c.id === activeId)
      const newIdx = col.cards.findIndex((c) => c.id === overId)
      setColumns((prev) => prev.map((c) => c.id === col.id ? { ...c, cards: arrayMove(c.cards, oldIdx, newIdx) } : c))
    }

    await supabase.from('cards').update({ column_id: col.id }).eq('id', activeId)
  }

  async function deleteCard(cardId: string, colId: string) {
    await supabase.from('cards').delete().eq('id', cardId)
    setColumns((prev) => prev.map((col) => col.id === colId ? { ...col, cards: col.cards.filter((c) => c.id !== cardId) } : col))
  }

  async function addCard(colId: string) {
    const title = newCardTitle.trim()
    if (!title || addingRef.current) return
    addingRef.current = true

    const col = columns.find((c) => c.id === colId)
    const position = col ? col.cards.length : 0

    const { data: card } = await supabase
      .from('cards').insert({ column_id: colId, title, position }).select('id, title, description, assignee, due_date, position').single()

    if (card) setColumns((prev) => prev.map((c) => c.id === colId ? { ...c, cards: [...c.cards, card] } : c))
    setNewCardTitle('')
    setAddingColId(null)
    addingRef.current = false
  }

  async function saveCard(updated: Partial<Card>) {
    if (!modalCard) return
    await supabase.from('cards').update(updated).eq('id', modalCard.id)
    setColumns((prev) => prev.map((col) => ({
      ...col,
      cards: col.cards.map((c) => c.id === modalCard.id ? { ...c, ...updated } : c),
    })))
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-400 text-sm animate-pulse">
        불러오는 중...
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600 transition-colors">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          홈으로
        </Link>
        <span className="text-gray-300">|</span>
        <h1 className="text-lg font-bold text-gray-900">{boardName}</h1>
      </header>

      <div className="flex-1 overflow-x-auto p-6">
        <DndContext sensors={sensors} collisionDetection={closestCorners}
          onDragStart={handleDragStart} onDragOver={handleDragOver} onDragEnd={handleDragEnd}>
          <div className="flex gap-4 items-start justify-center min-w-max mx-auto">
            {columns.map((col, colIdx) => (
              <DroppableColumn
                key={col.id} col={col} colIdx={colIdx}
                addingColId={addingColId} newCardTitle={newCardTitle}
                setNewCardTitle={setNewCardTitle} setAddingColId={setAddingColId}
                onAddCard={addCard} onDeleteCard={deleteCard} onOpenCard={setModalCard}
              />
            ))}
          </div>
          <DragOverlay>
            {activeCard && (
              <div className="bg-white rounded-lg shadow-lg px-3 py-2.5 w-72 rotate-2 opacity-90">
                <p className="text-sm text-gray-800">{activeCard.title}</p>
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </div>

      {modalCard && (
        <CardModal
          card={modalCard}
          onClose={() => setModalCard(null)}
          onSave={saveCard}
        />
      )}
    </div>
  )
}
