export default async function BoardPage({
  params,
}: {
  params: Promise<{ boardId: string }>
}) {
  const { boardId } = await params

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-10">
      <p className="text-gray-500">보드 ID: {boardId}</p>
      <p className="text-gray-400 text-sm mt-2">칸반 보드 구현 예정</p>
    </main>
  )
}
