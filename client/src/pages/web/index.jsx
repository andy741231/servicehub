import { useParams } from 'react-router-dom';
import WebEditor from './editor/WebEditor';

/** Every page gets an editor of its own, so nothing of one page can end up in another. */
export default function WebIndex() {
  const { slug } = useParams();
  return <WebEditor key={slug} />;
}
