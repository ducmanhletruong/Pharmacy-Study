import { notFound, redirect } from 'next/navigation'
import { currentActor } from '../../../server/auth/actor'
import { readAuthConfig } from '../../../config'
import { getActiveRecallChapter } from '../../../data/active-recall/vsks1'
import { SiteHeader } from '../../../components/site-header'
import { ChapterView } from '../../../components/active-recall/chapter-view'

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ chapter: string }>
}) {
  const { chapter: slug } = await params
  const actor = await currentActor()
  if (!actor)
    redirect(`/login?next=${encodeURIComponent(`/active-recall/${slug}`)}`)
  const chapter = getActiveRecallChapter(slug)
  if (!chapter) notFound()
  return (
    <>
      <SiteHeader
        member={{ name: actor.name, role: actor.role }}
        canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
      />
      <ChapterView chapter={chapter} />
    </>
  )
}
