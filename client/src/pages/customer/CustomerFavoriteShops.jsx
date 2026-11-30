import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartOff } from 'lucide-react';
import { favoritesAPI } from '../../services/api';
import { PageHeader, ResourcePanel, pickList, useResource } from '../../components/ResourcePanel';
import { useToast } from '../../context/ToastContext';
import { truncate } from '../../utils/helpers';

const shopOf = (favorite) => (favorite?.shop && typeof favorite.shop === 'object' ? favorite.shop : favorite);
const idOf = (favorite) => shopOf(favorite)?._id || favorite?.shopId;

const CustomerFavoriteShops = () => {
  const toast = useToast();
  const [busyId, setBusyId] = useState(null);
  const favorites = useResource(() => favoritesAPI.shops(), []);
  const items = pickList(favorites.data, ['favorites', 'shops']);

  const remove = async (favorite) => {
    const id = idOf(favorite);
    if (!id) return;
    setBusyId(id);
    try {
      const result = await favoritesAPI.removeShop(id);
      toast(result?.message || 'Removed from favorite shops');
      favorites.load();
    } catch (error) {
      toast(error?.message || 'Could not remove favorite shop', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="phase-stack">
      <PageHeader eyebrow="Saved shops" title="Favorite shops" description="Follow the shops you like and visit them directly." />

      <ResourcePanel
        eyebrow="Following"
        title="Your shops"
        loading={favorites.loading}
        error={favorites.error}
        onRetry={favorites.load}
        onRefresh={favorites.load}
        items={items}
        keyField={(item) => idOf(item) || item?._id}
        emptyMessage="You have not saved any shops yet."
        emptyAction="Explore shops"
        emptyTo="/shop"
        renderCard={(favorite) => {
          const shop = shopOf(favorite);
          const id = idOf(favorite);
          const logo = shop?.logo;
          return (
            <article className="favorite-card" key={id}>
              {logo ? <img src={logo} alt={shop.name || 'Favorite shop'} /> : <div className="favorite-card__placeholder">{shop?.name?.charAt(0) || '—'}</div>}
              <div className="favorite-card__body">
                <strong>{shop?.name || 'Shop'}</strong>
                {shop?.description && <p>{truncate(shop.description, 100)}</p>}
                <div className="resource-actions">
                  {id && <Link className="btn btn--outline btn--sm" to={`/shops/${id}`}>Visit shop</Link>}
                  <button type="button" className="btn btn--danger btn--sm" disabled={busyId === id} onClick={() => remove(favorite)}>
                    <HeartOff size={14} /> Unfollow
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

export default CustomerFavoriteShops;
