import { Router } from 'express';
import {
  createTicket,
  getMyTickets,
  getTicketById,
  addTicketMessage,
  updateTicketStatus,
  getTickets,
} from '../controllers/supportTicketController.js';
import { protect, authorize, adminOnly, ROLES } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  ticketSchema,
  ticketMessageSchema,
  ticketStatusSchema,
  listTicketsQuerySchema,
  ticketIdParamSchema,
} from '../validators/supportTicket.js';

const router = Router();

const ticketRequester = authorize(ROLES.CUSTOMER, ROLES.SELLER);

router.use(protect);

router.post('/', ticketRequester, validate(ticketSchema), createTicket);
router.get('/mine', ticketRequester, getMyTickets);
router.get('/', adminOnly, validate(listTicketsQuerySchema, 'query'), getTickets);
// Ownership for these two is enforced in the controller after loading the ticket.
router.post('/:id/messages', validate(ticketIdParamSchema, 'params'), validate(ticketMessageSchema), addTicketMessage);
router.patch('/:id/status', adminOnly, validate(ticketIdParamSchema, 'params'), validate(ticketStatusSchema), updateTicketStatus);
router.get('/:id', validate(ticketIdParamSchema, 'params'), getTicketById);

export default router;
