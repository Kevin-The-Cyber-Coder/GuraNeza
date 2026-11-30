import { useParams } from 'react-router-dom';
import { shopsAPI } from '../services/api';
import ProductCard from '../components/ProductCard';
import { Breadcrumbs, EmptyState, ErrorState, Loader } from '../components/Common';
import { pickList, useResource } from '../components/ResourcePanel';

const OBJECT_ID = /^[a-f\d]{24}$/i;

const PublicShop = () => {
  const { id } = useParams();
  const isObjectId = OBJECT_ID.test(id || '');
  const resource = useResource(
    () => (isObjectId ? shopsAPI.publicById(id) : shopsAPI.publicBySlug(id)),
    [id]
  );

  if (resource.loading) return <div className="container page-section"><Loader label="Loading shop..." /></div>;
  if (resource.error) {
    return (
      <div className="container page-section">
        <Breadcrumbs items={[{ label: 'Shop', to: '/shop' }, { label: 'Shop details' }]} />
        <ErrorState message={resource.error} onRetry={resource.load} />
      </div>
    );
  }

  const shop = resource.data?.shop;
  const products = pickList(resource.data, ['products']);
  const cover = shop?.cover;
  const logo = shop?.logo;

  return (
    <div className="container page-section public-shop">
      <Breadcrumbs items={[{ label: 'Shop', to: '/shop' }, { label: shop?.name || 'Shop' }]} />

      <header className="public-shop__hero">
        {cover && <img className="public-shop__cover" src={cover} alt="" />}
        <div className="public-shop__identity">
          {logo && <img className="public-shop__logo" src={logo} alt={shop?.name || 'Shop logo'} />}
          <div>
            <span className="eyebrow">Marketplace shop</span>
            <h1>{shop?.name || 'Shop'}</h1>
            {shop?.description && <p>{shop.description}</p>}
            <span className="public-shop__count">{products.length} product{products.length === 1 ? '' : 's'}</span>
          </div>
        </div>
      </header>

      {products.length === 0 ? (
        <EmptyState
          title="No products yet"
          message="This shop has not published any products."
          action="Explore the marketplace"
          to="/shop"
        />
      ) : (
        <div className="product-grid product-grid--shop">
          {products.map((product, index) => <ProductCard key={product._id} product={product} index={index} />)}
        </div>
      )}
    </div>
  );
};

export default PublicShop;
