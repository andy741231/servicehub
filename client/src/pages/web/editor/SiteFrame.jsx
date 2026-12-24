/**
 * SiteFrame — what is on the canvas only to be seen with the rest: the site's
 * header and footer around a page, the start of the home page between those two.
 * Point at it, and it says where it is edited: a click goes there (what you did
 * here is saved first). `to`: that address; without one it is only a picture.
 */
import { Link } from 'react-router-dom';

export default function SiteFrame({ to, state, name, note, className = '', children }) {
  return (
    <div className={`site-editor-frame ${className}`}>
      <div className="site-editor-frame-content" inert="" aria-hidden="true">{children}</div>
      {to && (
        <div className="site-editor-frame-cta site-editor-chrome">
          <Link to={to} state={state} className="site-editor-ui inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-text-base text-xs font-semibold shadow-[0_2px_8px_rgba(16,20,30,0.18)] hover:text-primary">
            Edit {name} · <span className="font-normal text-muted">{note}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
