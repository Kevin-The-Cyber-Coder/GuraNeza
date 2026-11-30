import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartOff } from 'lucide-react';
import { favoritesAPI } from '../../services/api';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { formatRWF } from '../../utils/helpers';

const productOf = (favorite) =>
  favorite?.product && typeof favorite.product === 'object' ? favorite.product : favorite;
const idOf = (favorite) => productOf(favorite)?._id || favorite?.productId;

const CustomerWishlist = () => {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const favorites = useResource(() => favoritesAPI.products(), []);
  const items = pickList(favorites.data, ['favorites', 'products']);

  const remove = async (favorite) => {
    const id = idOf(favorite);
    if (!id) return;
    setBusyId(id);
    try {
      const result = await favoritesAPI.removeProduct(id);
      toast(result?.message || 'Removed from wishlist');
      favorites.load();
    } catch (error) {
      toast(error?.message || 'Could not remove favorite', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Saved items" title="Wishlist" description="Products you saved for later, straight from your favorites list." />

      <ResourcePanel
        eyebrow="Favorites"
        title="Saved products"
        loading={favorites.loading}
        error={favorites.error}
        onRetry={favorites.load}
        onRefresh={favorites.load}
        items={items}
        keyField={(item) => idOf(item) || item?._id}
        emptyMessage="You have not saved any products yet."
        emptyAction="Browse products"
        emptyTo="/shop"
        renderCard={(favorite) => {
          const product = productOf(favorite);
          const id = idOf(favorite);
          const image = product?.images?.[0] || product?.image;
          return (
            <article className="favorite-card" key={id}>
              {image ? <img src={image} alt={product.name || 'Favorite product'} /> : <div className="favorite-card__placeholder">No image</div>}
              <div className="favorite-card__body">
                <strong>{product?.name || 'Product'}</strong>
                {product?.price !== undefined && <span>{formatRWF(product.price)}</span>}
                <div className="resource-actions">
                  {id && <Link className="btn btn--outline btn--sm" to={`/product/${id}`}>View product</Link>}
                  <button type="button" className="btn btn--danger btn--sm" disabled={busyId === id} onClick={() => remove(favorite)}>
                    <HeartOff size={14} /> Remove
                  </button>
                </div>
              </div>
            </article>
          );
        }}
      />
    </div>
  );
};

export default CustomerWishlist;
