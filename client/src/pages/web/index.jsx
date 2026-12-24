import { useParams } from 'react-router-dom';
import WebEditor from './editor/WebEditor';

/** Every page gets an editor of its own, so nothing of one page can end up in another. So do the header and footer. */
export default function WebIndex({ headerFooter = false }) {
  const { slug } = useParams();
  return <WebEditor key={headerFooter ? 'header and footer' : slug} headerFooter={headerFooter} />;
}
