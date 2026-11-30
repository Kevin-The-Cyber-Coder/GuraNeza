import Product from '../models/Product.js';
import Review from '../models/Review.js';

const withSession = (query, session) => (session ? query.session(session) : query);

/** Round to one decimal place without floating-point noise. */
const roundAverage = (value) => Math.round(value * 10) / 10;

/**
 * Recalculates the denormalised rating fields on a product from approved reviews only.
 * Pending, rejected and hidden reviews never affect the public rating.
 *
 * @param {import('mongoose').Types.ObjectId|string} productId
 * @param {import('mongoose').ClientSession|null} [session]
 * @returns {Promise<{average: number, count: number}>}
 */
export const recalculateProductRating = async (productId, session) => {
  const reviews = await withSession(
    Review.find({ product: productId, status: 'approved' }).select('rating'),
    session
  ).lean();

  const count = reviews.length;
  const average = count
    ? roundAverage(reviews.reduce((sum, review) => sum + review.rating, 0) / count)
    : 0;

  await Product.updateOne(
    { _id: productId },
    { $set: { rating: average, numReviews: count } },
    session ? { session } : {}
  );

  return { average, count };
};

export default recalculateProductRating;
