import { Link } from 'react-router-dom';
import { MapPin, ArrowRight } from 'lucide-react';
import Logo from './Logo';
import { developers } from '../data/developers';

const Footer = () => (

    <footer className="site-footer">
      <div className="container footer-top">
        <div className="footer-brand">
          <Logo wide />
          <p>
            Your trusted neighbourhood shop for quality products at fair prices.
            From everyday essentials to something special — we bring good things closer to you.
          </p>
        </div>

        <div className="footer-col">
          <h4>Shop</h4>
          <Link to="/shop">All Products</Link>
          <Link to="/shop?category=Electronics">Electronics</Link>
          <Link to="/shop?category=Fashion">Fashion</Link>
          <Link to="/shop?category=Home%20%26%20Living">Home & Living</Link>
          <Link to="/shop?category=Groceries">Groceries</Link>
        </div>

        <div className="footer-col">
          <h4>Customer Care</h4>
          <Link to="/track-order">Track Your Order</Link>
          <Link to="/my-orders">My Orders</Link>
          <Link to="/contact">Contact Us</Link>
          <Link to="/register">Create an Account</Link>
          <Link to="/shop?featured=true">Featured Deals</Link>
        </div>

        <div className="footer-col footer-contact">
          <h4>Visit Us</h4>
          <p><MapPin size={16} /> Kigali, Rwanda</p>
          <Link to="/contact"><ArrowRight size={16} /> Contact the GuraNeza team</Link>
        </div>

        <div className="footer-newsletter">
          <h4>Sell on GuraNeza</h4>
          <p>Bring your business online with your own digital shop.</p>
          <Link to="/become-a-seller" className="btn btn--outline btn--sm">Become a seller <ArrowRight size={16} /></Link>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>
          © {new Date().getFullYear()} GuraNeza. All rights reserved. Built by{' '}
          {developers.map((developer, index) => (
            <span key={developer.name}>
              {index > 0 && ' & '}
              <a className="footer-credit" href={developer.github} target="_blank" rel="noreferrer">
                {developer.name}
              </a>
            </span>
          ))}
        </span>
        <span>Made with care in Kigali, Rwanda 🇷🇼</span>
      </div>
    </footer>
  );

export default Footer;
