import { useParams } from 'react-router-dom';
import { Breadcrumbs } from '../components/Common';
import ReviewsManager from './shared/ReviewsManager';

const ProductReviews = () => {
  const { id } = useParams();

  return (
    <div className="container page-section">
      <Breadcrumbs items={[{ label: 'Shop', to: '/shop' }, { label: 'Product reviews' }]} />
      <ReviewsManager mode="product" productId={id} />
    </div>
  );
};

export default ProductReviews;
