import { Eye, EyeOff, Star } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { DataTable } from '../components/DataTable.jsx';
import { Loading } from '../components/Loading.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { endpoints } from '../services/api.js';
import { compactDate } from '../utils/format.js';
import { useApi } from '../hooks/useApi.js';

const pageSize = 20;

export default function Reviews() {
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState('');
  const { data, loading, refetch } = useApi(() => endpoints.mealReviews({ page, limit: pageSize }), [page]);
  const reviews = data?.items || [];
  const meta = data?.meta || { total: 0, pages: 0 };

  const toggleVisibility = async (review) => {
    setBusyId(review.id);
    try {
      await endpoints.updateMealReviewVisibility(review.id, !review.isVisible);
      toast.success(review.isVisible ? 'Review hidden from customer apps' : 'Review shown on customer apps');
      refetch();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not update review visibility');
    } finally {
      setBusyId('');
    }
  };

  const columns = [
    { key: 'meal', label: 'Meal', render: (review) => review.menuItem?.name || 'Deleted meal' },
    { key: 'customerName', label: 'Customer' },
    { key: 'rating', label: 'Rating', render: (review) => <span className="inline-flex items-center gap-1"><Star size={14} className="text-amber-500" fill="currentColor" />{review.rating}/5</span> },
    {
      key: 'comment',
      label: 'Review',
      render: (review) => <p className="max-w-[360px] whitespace-normal text-sm text-muted">{review.comment || 'No written comment'}</p>
    },
    { key: 'createdAt', label: 'Submitted', render: (review) => compactDate(review.createdAt) },
    {
      key: 'visibility',
      label: 'App visibility',
      render: (review) => (
        <button
          className="btn-secondary inline-flex items-center gap-2"
          type="button"
          disabled={busyId === review.id}
          onClick={() => toggleVisibility(review)}
          aria-label={`${review.isVisible ? 'Hide' : 'Show'} review by ${review.customerName}`}
        >
          {review.isVisible ? <><EyeOff size={16} /> Hide</> : <><Eye size={16} /> Show</>}
        </button>
      )
    }
  ];

  return (
    <>
      <PageHeader title="Customer reviews" description="Hide or restore reviews shown in the mobile and web customer apps." />
      {loading ? <Loading label="Loading reviews" /> : (
        <>
          <DataTable columns={columns} rows={reviews} empty="No customer reviews yet" />
          {meta.pages > 1 ? (
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm text-muted">{meta.total} reviews</p>
              <div className="flex gap-2">
                <button className="btn-secondary" type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
                <span className="self-center text-sm font-bold text-brand-purple">Page {page} of {meta.pages}</span>
                <button className="btn-secondary" type="button" disabled={page >= meta.pages} onClick={() => setPage((current) => current + 1)}>Next</button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
