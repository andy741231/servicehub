import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Save, Eye, Send, Clock, ArrowLeft } from 'lucide-react';
import TiptapEditor from '../../components/TiptapEditor';
import BuilderHistoryControls from '../../components/builder/BuilderHistoryControls';
import BuilderPreviewControls from '../../components/builder/BuilderPreviewControls';
import BuilderSaveStatus from '../../components/builder/BuilderSaveStatus';
import BuilderToolbar from '../../components/builder/BuilderToolbar';
import useDocumentHistory from '../../components/builder/useDocumentHistory';
import useEmailStore from './store/emailStore';
import api from '../../utils/api';
import { useAlert, useConfirm } from '../../components/Dialog';

// For a date and time field, which works in this computer's time zone.
const localTime = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const formatTime = (iso) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const reason = (error, fallback) => error.response?.data?.error || fallback;

export default function CampaignComposer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;
  
  const { mailingLists, fetchMailingLists, fetchCampaignById, createCampaign, updateCampaign, sendCampaign, loading } = useEmailStore();
  const { alertDialog, AlertDialogMount } = useAlert();
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { value: campaign, commit: setCampaign, reset, undo, redo, canUndo, canRedo } = useDocumentHistory({
    name: '',
    subject: '',
    bodyHtml: '',
    mailingListId: ''
  });
  // What the server has. Undo and redo leave this alone.
  const [saved, setSaved] = useState({ id: null, status: 'draft', scheduledAt: null });
  const isScheduled = saved.status === 'scheduled' && !!saved.scheduledAt;

  const [showPreview, setShowPreview] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduleError, setScheduleError] = useState('');
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [saveStatus, setSaveStatus] = useState('idle');
  const [templates, setTemplates] = useState([]);

  useEffect(() => {
    fetchMailingLists();
    api.get('/email/templates').then(({ data }) => setTemplates(data)).catch(() => setTemplates([]));
    if (!isEditing || !id) return;
    fetchCampaignById(id)
      .then((loadedCampaign) => {
        setSaved(loadedCampaign);
        reset({
          name: loadedCampaign.name || '',
          subject: loadedCampaign.subject || '',
          bodyHtml: loadedCampaign.bodyHtml || '',
          mailingListId: loadedCampaign.mailingListId || ''
        });
      })
      .catch((error) => console.error('Failed to load campaign:', error));
  }, [fetchCampaignById, fetchMailingLists, id, isEditing, reset]);

  // Saves what's on the screen, and keeps the send time unless given another.
  // A new campaign is created once: after that it's this one that's updated.
  const save = async (scheduledAt = isScheduled ? saved.scheduledAt : null) => {
    // No list chosen yet is null to the database, not an empty id.
    const data = { ...campaign, mailingListId: campaign.mailingListId || null, scheduledAt };
    const campaignId = id || saved.id;
    const result = campaignId ? await updateCampaign(campaignId, data) : await createCampaign(data);
    setSaved(result);
    return result;
  };

  const handleSave = async () => {
    // Validate required fields
    if (!campaign.name || !campaign.subject || !campaign.bodyHtml) {
      await alertDialog({
        title: 'Missing Information',
        message: 'Please fill in campaign name, subject, and content.',
        variant: 'warning',
      });
      return;
    }

    setSaveStatus('saving');
    try {
      await save();
      if (!isEditing) navigate('/hub-admin/email');
      setSaveStatus('saved');
    } catch (error) {
      console.error('Failed to save campaign:', error);
      setSaveStatus('error');
      await alertDialog({
        title: 'Save Failed',
        message: reason(error, 'Failed to save campaign. Please try again.'),
        variant: 'danger',
      });
    }
  };

  const handleSend = async () => {
    // Validate required fields
    if (!campaign.name || !campaign.subject || !campaign.bodyHtml || !campaign.mailingListId) {
      await alertDialog({
        title: 'Missing Information',
        message: 'Please fill in all required fields: campaign name, subject, content, and recipient list.',
        variant: 'warning',
      });
      return;
    }

    // Asked before saving, so Cancel changes nothing.
    const list = mailingLists.find((item) => item.id === campaign.mailingListId);
    const listName = list ? `“${list.name}”` : 'the chosen list';
    // "Up to": the list's count includes people who unsubscribed, and they are left out.
    const size = list?.count ? ` (up to ${list.count.toLocaleString()} ${list.count === 1 ? 'person' : 'people'})` : '';
    const ok = await confirmDialog({
      title: 'Send this campaign now?',
      message: [
        saved.status === 'paused'
          ? `“${campaign.name}” will be emailed to everyone subscribed to ${listName}${size} who hasn’t received it yet.`
          : `“${campaign.name}” will be emailed to everyone subscribed to ${listName}${size}.`,
        isScheduled && `It won’t wait for ${formatTime(saved.scheduledAt)}.`,
        'Emails that have gone out can’t be taken back.',
      ].filter(Boolean).join(' '),
      confirmLabel: 'Send Now',
      variant: 'warning',
    });
    if (!ok) return;

    try {
      // The server sends what is saved, so save first.
      const { id: campaignId } = await save();
      await sendCampaign(campaignId);
      navigate('/hub-admin/email');
    } catch (error) {
      console.error('Failed to send campaign:', error);
      await alertDialog({
        title: 'Send Failed',
        message: reason(error, 'Failed to send campaign. Please try again.'),
        variant: 'danger',
      });
    }
  };

  const openSchedule = () => {
    setScheduledDate(isScheduled ? localTime(new Date(saved.scheduledAt)) : '');
    setScheduleError('');
    setShowSchedule(true);
  };

  const handleSchedule = async () => {
    if (!campaign.name || !campaign.subject || !campaign.bodyHtml || !campaign.mailingListId) {
      setScheduleError('Fill in the campaign name, subject, recipient list and content first.');
      return;
    }
    const time = new Date(scheduledDate);
    if (time <= new Date()) {
      setScheduleError('Choose a time that is still to come.');
      return;
    }
    setScheduleError('');
    try {
      await save(time.toISOString()); // with its time zone, which the server can't know
      setShowSchedule(false);
      navigate('/hub-admin/email');
    } catch (error) {
      console.error('Failed to schedule campaign:', error);
      setScheduleError(reason(error, 'The campaign couldn’t be scheduled. Please try again.'));
    }
  };

  const handleUnschedule = async () => {
    setScheduleError('');
    try {
      await save(null);
      setShowSchedule(false);
    } catch (error) {
      console.error('Failed to cancel the schedule:', error);
      setScheduleError(reason(error, 'The schedule couldn’t be cancelled. Please try again.'));
    }
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      const isInputTarget = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) || event.target.isContentEditable;
      if (isInputTarget) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if (modifier && (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey))) {
        event.preventDefault();
        redo();
      } else if (modifier && event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSave, redo, undo]);

  if (showPreview) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-2xl mx-auto p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-display font-bold text-text-base">Preview</h2>
            <button
              onClick={() => setShowPreview(false)}
              className="flex items-center gap-2 px-4 py-2.5 bg-surface border border-border rounded-base hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[44px] font-medium transition-colors duration-150"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="text-body">Back to Editor</span>
            </button>
          </div>
          <div className={`${previewDevice === 'mobile' ? 'mx-auto max-w-sm' : previewDevice === 'tablet' ? 'mx-auto max-w-xl' : ''} bg-surface border border-border rounded-card shadow-card p-8`}>
            <h1 className="text-heading font-semibold text-text-base mb-4">{campaign.subject || 'Subject Line'}</h1>
            <div 
              className="prose max-w-none"
              dangerouslySetInnerHTML={{ __html: campaign.bodyHtml || '<p>Email content will appear here...</p>' }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <BuilderToolbar
          title={isEditing ? 'Edit Campaign' : 'New Campaign'}
          description={isScheduled ? `Scheduled for ${formatTime(saved.scheduledAt)}`
            : saved.status === 'paused' ? 'Paused'
            : saved.status === 'sending' ? 'Being sent'
            : saved.status === 'sent' ? 'Already sent'
            : 'Email campaign draft'}
          onBack={() => navigate('/hub-admin/email')}
          status={<BuilderSaveStatus status={saveStatus} />}
        >
          <BuilderHistoryControls onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} />
          <BuilderPreviewControls value={previewDevice} onChange={setPreviewDevice} />
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="flex min-h-[40px] items-center gap-2 rounded-base border border-border bg-surface-raised px-3 py-2 text-body font-medium transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
            title="Preview campaign"
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">Preview</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="flex min-h-[40px] items-center gap-2 rounded-base border border-border bg-surface-raised px-3 py-2 text-body font-medium transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
            title={isScheduled ? 'Save and keep the schedule' : 'Save as draft'}
          >
            <Save className="h-4 w-4" />
            <span className="hidden sm:inline">{isScheduled ? 'Save' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            onClick={openSchedule}
            className="flex min-h-[40px] items-center gap-2 rounded-base border border-border bg-surface-raised px-3 py-2 text-body font-medium transition-colors hover:bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
            title="Schedule campaign"
          >
            <Clock className="h-4 w-4" />
            <span className="hidden sm:inline">Schedule</span>
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={loading}
            className="flex min-h-[40px] items-center gap-2 rounded-base bg-primary px-3 py-2 text-body font-medium text-inverse transition-colors hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
            title="Send immediately"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send Now</span>
          </button>
        </BuilderToolbar>

        {/* Editor Area */}
        <div className="flex-1 overflow-y-auto p-8">
          <div className="max-w-4xl mx-auto">
            {saved.status === 'paused' && (
              <p role="note" className="mb-6 rounded-card border border-border bg-warning-light p-4 text-body text-text-base">
                This campaign is paused: it wasn’t sent, or not to everyone. Check it, then press Send Now. Only people who haven’t received it yet will get it.
              </p>
            )}
            <div className="bg-surface border border-border rounded-card shadow-card p-6 mb-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-label text-muted mb-2">Campaign Name</label>
                  <input
                    type="text"
                    value={campaign.name}
                    onChange={(e) => setCampaign((current) => ({ ...current, name: e.target.value }))}
                    placeholder="e.g., Summer Newsletter"
                    className="w-full h-11 px-3 border border-border-strong rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 text-body placeholder:text-subtle"
                  />
                </div>
                <div>
                  <label className="block text-label text-muted mb-2">Start from a template</label>
                  <select
                    defaultValue=""
                    onChange={(event) => {
                      const template = templates.find((item) => item.id === event.target.value);
                      if (!template) return;
                      setCampaign((current) => ({ ...current, subject: template.subject || current.subject, bodyHtml: template.bodyHtml }));
                    }}
                    className="w-full h-11 px-3 border border-border-strong rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 text-body"
                  >
                    <option value="">Choose a saved template…</option>
                    {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-label text-muted mb-2">Subject Line</label>
                  <input
                    type="text"
                    value={campaign.subject}
                    onChange={(e) => setCampaign((current) => ({ ...current, subject: e.target.value }))}
                    placeholder="e.g., Your Summer Updates Are Here"
                    className="w-full h-11 px-3 border border-border-strong rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 text-body placeholder:text-subtle"
                  />
                </div>
                <div>
                  <label className="block text-label text-muted mb-2">Recipient List</label>
                  <select
                    value={campaign.mailingListId}
                    onChange={(e) => setCampaign((current) => ({ ...current, mailingListId: e.target.value }))}
                    className="w-full h-11 px-3 border border-border-strong rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 text-body"
                  >
                    <option value="">Select a list...</option>
                    {mailingLists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name} ({list.count ? list.count.toLocaleString() : '0'} subscribers)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-surface border border-border rounded-card shadow-card p-6">
              <div className="mb-4">
                <label className="block text-label text-muted mb-2">Email Content</label>
                <p className="text-small text-muted mb-4">
                  Filled in for each person, also in the subject line:{' '}
                  {['name', 'firstName', 'lastName', 'email'].map((field) => (
                    <code key={field} className="mr-1 bg-surface-raised px-1.5 py-0.5 rounded text-code">{`{{${field}}}`}</code>
                  ))}
                  Left blank for people without a name on the list.
                </p>
              </div>
              <div className="min-h-[400px]">
                <TiptapEditor
                  value={campaign.bodyHtml}
                  onChange={(content) => setCampaign((current) => ({ ...current, bodyHtml: content }))}
                  placeholder="Write your email content here..."
                  minHeight={400}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Schedule Modal */}
      {showSchedule && (
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
          onMouseDown={e => { if (e.target === e.currentTarget) setShowSchedule(false); }}
          onKeyDown={e => { if (e.key === 'Escape') setShowSchedule(false); }}
        >
          <div 
            className="bg-surface rounded-2xl shadow-2xl p-6 max-w-md w-full mx-4 overflow-hidden animate-[fadeInScale_0.15s_ease-out]"
            onMouseDown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-campaign-title"
          >
            <h3 id="schedule-campaign-title" className="text-heading font-semibold text-text-base mb-4">Schedule Campaign</h3>
            <div className="space-y-4">
              <div>
                <label htmlFor="campaign-send-time" className="block text-label text-muted mb-2">Send Date & Time</label>
                <input
                  id="campaign-send-time"
                  type="datetime-local"
                  min={localTime(new Date())}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full h-11 px-3 border border-border-strong rounded-base bg-surface focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 text-body"
                />
                <p className="mt-2 text-small text-muted">
                  Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')}. Goes out within a minute or two of this time.
                </p>
              </div>
              {scheduleError && <p role="alert" className="text-body text-danger">{scheduleError}</p>}
              <div className="flex flex-wrap justify-end gap-2 pt-4">
                {isScheduled && (
                  <button
                    onClick={handleUnschedule}
                    disabled={loading}
                    className="mr-auto px-4 py-2.5 text-danger rounded-base hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[44px] font-medium transition-colors duration-base disabled:opacity-50"
                  >
                    Don’t send
                  </button>
                )}
                <button
                  onClick={() => setShowSchedule(false)}
                  className="px-4 py-2.5 bg-surface border border-border rounded-base hover:bg-surface-raised focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[44px] font-medium transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSchedule}
                  disabled={!scheduledDate || loading}
                  className="px-4 py-2.5 bg-primary text-inverse rounded-base hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[44px] font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Schedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      
      {AlertDialogMount}
      {ConfirmDialogMount}
    </div>
  );
}
