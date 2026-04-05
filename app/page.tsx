'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import type { Board } from '@/types'

const DEFAULT_COLUMNS = ['할 일', '진행 중', '완료']

export default function HomePage() {
  const router = useRouter()
  const [boards, setBoards] = useState<Board[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [newBoardName, setNewBoardName] = useState('')
  const [creating, setCreating] = useState(false)
  const creatingRef = useRef(false)  // 동기 잠금 (state는 비동기라 중복 호출 방지 불가)

  useEffect(() => {
    fetchBoards()
  }, [])

  async function fetchBoards() {
    setLoading(true)
    const { data } = await supabase
      .from('boards')
      .select('*')
      .order('created_at', { ascending: false })
    setBoards(data ?? [])
    setLoading(false)
  }

  async function handleCreate() {
    const name = newBoardName.trim()
    if (!name || creatingRef.current) return
    creatingRef.current = true
    setCreating(true)

    // 보드 생성
    const { data: board, error } = await supabase
      .from('boards')
      .insert({ name })
      .select()
      .single()

    if (error || !board) {
      creatingRef.current = false
      setCreating(false)
      return
    }

    // 기본 컬럼 3개 자동 생성
    await supabase.from('columns').insert(
      DEFAULT_COLUMNS.map((colName, i) => ({
        board_id: board.id,
        name: colName,
        position: i,
      }))
    )

    setNewBoardName('')
    setShowModal(false)
    creatingRef.current = false
    setCreating(false)
    await fetchBoards()  // 로컬 state 수동 추가 대신 DB에서 리패치
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    // cascade 삭제는 DB에서 처리
    await supabase.from('boards').delete().eq('id', id)
    setBoards((prev) => prev.filter((b) => b.id !== id))
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-10">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold text-gray-900">내 보드</h1>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <span className="text-lg leading-none">+</span>
            새 보드 추가
          </button>
        </div>

        {/* Board Grid */}
        {loading ? (
          <div className="flex justify-center py-24 text-gray-400">
            <p className="text-sm animate-pulse">불러오는 중...</p>
          </div>
        ) : boards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-gray-400">
            <p className="text-5xl mb-4">📋</p>
            <p className="text-lg font-medium">보드가 없어요</p>
            <p className="text-sm mt-1">새 보드를 추가해 프로젝트를 시작해보세요.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {boards.map((board) => (
              <div
                key={board.id}
                onClick={() => router.push(`/board/${board.id}`)}
                className="group relative bg-white border border-gray-200 rounded-xl p-5 cursor-pointer hover:shadow-md hover:border-blue-300 transition-all"
              >
                <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center mb-3">
                  <span className="text-blue-600 text-xl">📌</span>
                </div>
                <h2 className="font-semibold text-gray-800 text-base truncate pr-6">
                  {board.name}
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  {new Date(board.created_at).toLocaleDateString('ko-KR')}
                </p>

                {/* Delete button */}
                <button
                  onClick={(e) => handleDelete(board.id, e)}
                  className="absolute top-4 right-4 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all p-1 rounded"
                  aria-label="보드 삭제"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Board Modal */}
      {showModal && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-gray-900 mb-4">새 보드 만들기</h2>
            <input
              type="text"
              placeholder="보드 이름을 입력하세요"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              autoFocus
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-4"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleCreate}
                disabled={!newBoardName.trim() || creating}
                className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-lg transition-colors"
              >
                {creating ? '생성 중...' : '만들기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
