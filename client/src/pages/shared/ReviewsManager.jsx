import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Pencil, Send, Trash2, X } from 'lucide-react';
import { productsAPI, reviewsAPI } from '../../services/api';
import { ConfirmDialog, StatusBadge } from '../../components/Common';
import { ConfigRows, Notice, PageHeader, ResourcePanel, pickList, pickObject, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../../utils/helpers';

const textOf = (review) => review?.comment || review?.text || review?.body || '';
const authorOf = (review) =>
  review?.user?.name || review?.customer?.name || review?.author?.name || review?.user?.email || '—';
const productOf = (review) =>
  review?.product?.name ||
  (typeof review?.product === 'string' ? review.product : null) ||
  review?.productId ||
  '—';
const replyOf = (review) => review?.reply?.text || review?.sellerReply?.text || review?.replyText || '';
const statusOf = (review) => review?.status || 'pending';

const Stars = ({ value }) => <span className="review-stars">★ {value ?? '—'}</span>;

const RatingSelect = ({ value, onChange }) => (
  <select value={value} onChange={onChange} required>
    {[1, 2, 3, 4, 5].map((rating) => (
      <option key={rating} value={rating}>{rating} star{rating > 1 ? 's' : ''}</option>
    ))}
  </select>
);

const ReviewForm = ({ products, onSubmit, busy, onCancel }) => {
  const [form, setForm] = useState({
    productId: products[0]?._id || '',
    rating: '5',
    comment: '',
  });
  const change = (event) => setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));

  return (
    <form className="admin-card phase-form" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
      <div className="admin-card__head">
        <div><h3>Write a review</h3><p>Share feedback on a product you received.</p></div>
      </div>
      <div className="form-grid">
        <label className="field field--full">
          <span>Product</span>
          <select name="productId" value={form.productId} onChange={change} required>
            <option value="">Select a product</option>
            {products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Rating</span>
          <RatingSelect value={form.rating} onChange={(event) => setForm((p) => ({ ...p, rating: event.target.value }))} />
        </label>
        <label className="field field--full">
          <span>Your review</span>
          <textarea name="comment" value={form.comment} onChange={change} rows={4} minLength={3} required placeholder="What did you think of this product?" />
        </label>
      </div>
      <div className="phase-form__actions">
        {onCancel && <button type="button" className="btn btn--outline btn--sm" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy || products.length === 0}>
          {busy ? 'Submitting...' : 'Submit review'}
        </button>
      </div>
    </form>
  );
};

const ReviewsManager = ({ mode = 'admin', productId }) => {
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const listResource = useResource(
    () => (mode === 'admin' || mode === 'seller' ? reviewsAPI.all({ status: statusFilter }) : Promise.resolve({})),
    [mode, statusFilter]
  );
  const mineResource = useResource(() => (mode === 'customer' ? reviewsAPI.mine() : Promise.resolve({})), [mode]);
  const productsResource = useResource(() => (mode === 'customer' ? productsAPI.list({ limit: 50 }) : Promise.resolve({})), [mode]);
  const productResource = useResource(() => (mode === 'product' ? productsAPI.get(productId) : Promise.resolve(null)), [mode, productId]);
  const productReviewsResource = useResource(
    () => (mode === 'product' ? reviewsAPI.forProduct(productId) : Promise.resolve({})),
    [mode, productId]
  );

  const isList = mode === 'admin' || mode === 'seller';
  const active = isList ? listResource : mode === 'customer' ? mineResource : productReviewsResource;
  const reviews = pickList(active.data, mode === 'product' ? [] : ['reviews']);
  const products = pickList(productsResource.data, ['products']);
  const summary = pickObject(productReviewsResource.data, 'summary');

  const run = async (action, message, onDone) => {
    setBusyId(true);
    try {
      const result = await action();
      toast(result?.message || message);
      onDone?.();
    } catch (error) {
      toast(error?.message || 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const moderate = (review, status) =>
    run(() => reviewsAPI.moderate(review._id, status), `Review ${status}`, active.load);

  const sendReply = (review) => {
    if (!replyText.trim()) return;
    run(
      () => reviewsAPI.reply(review._id, replyText.trim()),
      'Reply submitted',
      () => { setReplyTo(null); setReplyText(''); active.load(); }
    );
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    await run(() => reviewsAPI.update(editing._id, { rating: Number(editing.rating), comment: editing.comment }), 'Review updated', active.load);
    setEditing(null);
  };

  const removeReview = () =>
    run(() => reviewsAPI.remove(deleting._id), 'Review deleted', () => { setDeleting(null); active.load(); });

  const columns = [
    ...(mode === 'product' ? [] : [{ key: 'product', label: 'Product', render: (r) => productOf(r) }]),
    ...(mode === 'customer' ? [] : [{ key: 'author', label: 'Customer', render: (r) => authorOf(r) }]),
    { key: 'rating', label: 'Rating', render: (r) => <Stars value={r.rating} /> },
    ...(mode === 'seller' || mode === 'product'
      ? [{ key: 'reply', label: 'Seller reply', render: (r) => replyOf(r) || <span className="muted-text">No reply yet</span> }]
      : [{ key: 'comment', label: 'Review', render: (r) => textOf(r) }]),
    ...(mode !== 'product' ? [{ key: 'status', label: 'Status', render: (r) => <StatusBadge status={statusOf(r)} /> }] : []),
    { key: 'date', label: 'Date', render: (r) => formatDate(r.createdAt) },
    ...(mode === 'admin' || mode === 'seller' || mode === 'customer'
      ? [{
          key: 'actions',
          label: 'Actions',
          render: (r) => (
            <div className="resource-actions">
              {mode === 'admin' && (
                <>
                  <button type="button" className="btn btn--outline btn--sm" disabled={!!busyId || statusOf(r) === 'approved'} onClick={() => moderate(r, 'approved')}><Check size={13} /> Approve</button>
                  <button type="button" className="btn btn--outline btn--sm" disabled={!!busyId || statusOf(r) === 'rejected'} onClick={() => moderate(r, 'rejected')}><X size={13} /> Reject</button>
                </>
              )}
              {mode === 'seller' && (
                <button type="button" className="btn btn--outline btn--sm" onClick={() => { setReplyTo(replyTo === r._id ? null : r._id); setReplyText(replyOf(r)); }}><Send size={13} /> Reply</button>
              )}
              {mode === 'customer' && (
                <>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing({ _id: r._id, rating: String(r.rating ?? 5), comment: textOf(r) })}><Pencil size={13} /> Edit</button>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleting(r)}><Trash2 size={13} /> Delete</button>
                </>
              )}
            </div>
          ),
        }]
      : []),
  ];

  const replyRow = (review) => replyTo === review._id ? (
    <div className="inline-reply">
      <label className="field"><span>Reply to this review</span><textarea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} required /></label>
      <button type="button" className="btn btn--primary btn--sm" disabled={!!busyId || !replyText.trim()} onClick={() => sendReply(review)}>Send reply</button>
      <button type="button" className="btn btn--outline btn--sm" onClick={() => setReplyTo(null)}>Cancel</button>
    </div>
  ) : null;

  return (
    <div className="phase-stack">
      <PageHeader
        eyebrow={mode === 'product' ? 'Storefront' : 'Reviews'}
        title={mode === 'product' ? 'Product reviews' : mode === 'admin' ? 'Reviews & moderation' : mode === 'seller' ? 'Customer reviews' : 'My reviews'}
        description={mode === 'product'
          ? productResource.data?.product?.name || 'Verified feedback from customers.'
          : mode === 'admin'
            ? 'Approve, reject and respond to customer feedback.'
            : mode === 'seller'
              ? 'Respond to reviews for your shop.'
              : 'Manage the reviews you have submitted.'}
        actions={mode === 'customer' && (
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Close form' : 'Write a review'}
          </button>
        )}
      />

      {mode === 'product' && summary && (
        <div className="admin-card">
          <ConfigRows config={summary} />
        </div>
      )}

      {mode === 'customer' && showForm && (
        products.length === 0 ? (
          <Notice tone="info" title="No products available">
            There are no products to review yet. <Link to="/shop">Browse the shop</Link> once products are published.
          </Notice>
        ) : (
          <ReviewForm products={products} busy={!!busyId} onCancel={() => setShowForm(false)} onSubmit={(form) =>
            run(
              () => reviewsAPI.create({ productId: form.productId, rating: Number(form.rating), comment: form.comment }),
              'Review submitted',
              () => { setShowForm(false); mineResource.load(); }
            )
          } />
        )
      )}

      {editing && (
        <form className="admin-card phase-form" onSubmit={saveEdit}>
          <div className="admin-card__head"><div><h3>Edit review</h3></div></div>
          <div className="form-grid">
            <label className="field"><span>Rating</span><RatingSelect value={editing.rating} onChange={(e) => setEditing((p) => ({ ...p, rating: e.target.value }))} /></label>
            <label className="field field--full"><span>Review</span><textarea rows={3} value={editing.comment} onChange={(e) => setEditing((p) => ({ ...p, comment: e.target.value }))} required /></label>
          </div>
          <div className="phase-form__actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className="btn btn--primary btn--sm" disabled={!!busyId}>{busyId ? 'Saving...' : 'Save review'}</button>
          </div>
        </form>
      )}

      <ResourcePanel
        eyebrow={isList ? 'Moderation queue' : 'Feedback'}
        title={mode === 'product' ? 'Customer reviews' : 'All reviews'}
        loading={active.loading}
        error={active.error}
        onRetry={active.load}
        onRefresh={active.load}
        items={reviews}
        columns={columns}
        emptyMessage="No reviews have been recorded yet."
        emptyAction={mode === 'product' ? 'Back to product' : mode === 'customer' ? 'Browse products' : undefined}
        emptyTo={mode === 'product' ? `/product/${productId}` : '/shop'}
        toolbar={isList && (
          <div className="phase-toolbar">
            <label className="field field--inline"><span>Status</span>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>
          </div>
        )}
        footer={mode === 'seller' && replyTo && reviews.find((r) => r._id === replyTo) && replyRow(reviews.find((r) => r._id === replyTo))}
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete review"
        message="This will permanently remove your review."
        tone="danger"
        confirmLabel="Delete review"
        loading={!!busyId}
        onCancel={() => setDeleting(null)}
        onConfirm={removeReview}
      />
    </div>
  );
};

export default ReviewsManager;
