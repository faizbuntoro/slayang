'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Editor from '@/components/Editor';
import { CURRENT_DOC_KEY } from '@/lib/storage';

export default function KanvasClient() {
  const searchParams = useSearchParams();
  const [docId, setDocId] = useState<string | null>(null);

  // Tentukan dokumen setelah mount: query ?doc= menang, lalu dokumen
  // terakhir yang dibuka, lalu 'utama' — sama seperti prototipe.
  useEffect(() => {
    let id = searchParams.get('doc');
    if (!id) {
      try { id = localStorage.getItem(CURRENT_DOC_KEY); } catch {}
    }
    setDocId(id || 'utama');
  }, [searchParams]);

  if (!docId) return null;
  return <Editor key={docId} docId={docId} />;
}
