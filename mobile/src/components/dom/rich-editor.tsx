'use dom';
import { CKEditor } from '@ckeditor/ckeditor5-react';
import { BlockQuote, Bold, ClassicEditor, Essentials, Heading, Italic, Link, List, Paragraph, Underline } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import type { DOMProps } from 'expo/dom';

/** CKEditor 5. A DOM component: normal React in the browser, a web view on phones. */
export default function RichEditor({ initialHtml, onChange }: { initialHtml: string; onChange: (html: string) => Promise<void>; dom?: DOMProps }) {
  return (
    <div style={{ color: '#2A1519' }}>
      <style>{'.ck-editor__editable{min-height:170px;font-size:16px} .ck-content ul,.ck-content ol{padding-left:24px} body{margin:0}'}</style>
      <CKEditor
        editor={ClassicEditor} data={initialHtml}
        config={{
          licenseKey: 'GPL',
          plugins: [Essentials, Paragraph, Heading, Bold, Italic, Underline, Link, List, BlockQuote],
          toolbar: ['heading', '|', 'bold', 'italic', 'underline', '|', 'link', 'bulletedList', 'numberedList', 'blockQuote', '|', 'undo', 'redo'],
        }}
        onChange={(_event, editor) => { onChange(editor.getData()); }}
      />
    </div>
  );
}
