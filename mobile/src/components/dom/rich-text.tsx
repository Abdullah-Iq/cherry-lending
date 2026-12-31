'use dom';
import type { DOMProps } from 'expo/dom';

/** Shows formatted text. The HTML was sanitised by the server before it was saved. */
export default function RichText({ html, color, linkColor }: { html: string; color: string; linkColor: string; dom?: DOMProps }) {
  return (
    <div className="rich" style={{ color, fontFamily: 'system-ui, sans-serif', fontSize: 16, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
      <style>{`.rich a{color:${linkColor}} .rich p:first-child{margin-top:0} .rich blockquote{margin:0;padding-left:14px;border-left:3px solid ${linkColor}} body{margin:0}`}</style>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
