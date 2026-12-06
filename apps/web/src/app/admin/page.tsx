import { BlueprintAdmin } from '../../components/blueprint-admin'
import Link from 'next/link'
import { ContentAdmin } from '../../components/content-admin'
import { notFound } from 'next/navigation'
import { authorize } from '@pharmacy/core/authz'
import { currentActor } from '../../server/auth/actor'
import { readAuthConfig } from '../../config'
import { SiteHeader } from '../../components/site-header'
export default async function AdminPage() {
  const actor = await currentActor()
  if (!authorize(actor, 'admin:access')) notFound()
  return (
    <>
      {actor && (
        <SiteHeader
          member={{ name: actor.name, role: actor.role }}
          canSignOut={readAuthConfig().AUTH_MODE !== 'dev'}
        />
      )}
      <main id="main-content" className="workspace">
        <section className="panel">
          <p className="eyebrow">PHARMACY STUDY</p>
          <h1>Khu vực quản trị lớp.</h1>
          <p>
            Kiểm tra câu hỏi và nguồn tài liệu, duyệt nội dung, xử lý phản hồi
            của học viên.
          </p>
          <Link href="/">Quay lại luyện tập →</Link>
        </section>
        <BlueprintAdmin />
        <ContentAdmin />
      </main>
    </>
  )
}
