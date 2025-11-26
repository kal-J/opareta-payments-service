import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentStatusDto } from './dto/update-payment-status.dto';
import { WebhookDto } from './dto/webhook.dto';
import { PaymentStatus, PaymentMethod, CURRENCY } from '@prisma/client';
import { AuthGuard } from '../auth/auth.guard';

describe('PaymentsController', () => {
  let controller: PaymentsController;
  let service: PaymentsService;

  const mockPayment = {
    id: 1,
    reference_id: 'PAY-1234567890-ABC123',
    customer_phone: '+256700000000',
    customer_email: 'test@example.com',
    amount: 1000.0,
    status: PaymentStatus.INITIATED,
    payment_method: PaymentMethod.MOBILE_MONEY,
    currency: CURRENCY.USD,
    provider_transaction_id: null,
    provider_name: 'Mobile Money Provider',
    created_at: new Date(),
    updated_at: new Date(),
    provider_details: {
      name: 'Mobile Money Provider',
      endpoint: 'https://provider.example.com/api/payments',
    },
  };

  const mockService = {
    createPayment: jest.fn(),
    getPaymentByReference: jest.fn(),
    updatePaymentStatus: jest.fn(),
    handleWebhook: jest.fn(),
  };

  const mockAuthGuard = {
    canActivate: jest.fn(() => true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [
        {
          provide: PaymentsService,
          useValue: mockService,
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue(mockAuthGuard)
      .compile();

    controller = module.get<PaymentsController>(PaymentsController);
    service = module.get<PaymentsService>(PaymentsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createPayment', () => {
    it('should create a payment', async () => {
      const createDto: CreatePaymentDto = {
        amount: 1000.0,
        currency: CURRENCY.USD,
        payment_method: PaymentMethod.MOBILE_MONEY,
        customer_phone: '+256700000000',
        customer_email: 'test@example.com',
      };

      const paymentWithRelations = {
        ...mockPayment,
        payment_method: { name: PaymentMethod.MOBILE_MONEY },
        currency: { name: CURRENCY.USD },
      };
      mockService.createPayment.mockResolvedValue(paymentWithRelations);

      const result = await controller.createPayment(createDto);

      expect(result).toHaveProperty('reference_id');
      expect(result).toHaveProperty('payment_method', PaymentMethod.MOBILE_MONEY);
      expect(result).toHaveProperty('currency', CURRENCY.USD);
      expect(mockService.createPayment).toHaveBeenCalledWith(createDto);
    });

    it('should handle NotFoundException when currency not found', async () => {
      const createDto: CreatePaymentDto = {
        amount: 1000.0,
        currency: CURRENCY.USD,
        payment_method: PaymentMethod.MOBILE_MONEY,
        customer_phone: '+256700000000',
        customer_email: 'test@example.com',
      };

      const notFoundError = new Error('Currency not found');
      mockService.createPayment.mockRejectedValue(notFoundError);

      await expect(controller.createPayment(createDto)).rejects.toThrow(
        'Currency not found',
      );
    });

    it('should handle NotFoundException when payment method not found', async () => {
      const createDto: CreatePaymentDto = {
        amount: 1000.0,
        currency: CURRENCY.USD,
        payment_method: PaymentMethod.MOBILE_MONEY,
        customer_phone: '+256700000000',
        customer_email: 'test@example.com',
      };

      const notFoundError = new Error('Payment method not found');
      mockService.createPayment.mockRejectedValue(notFoundError);

      await expect(controller.createPayment(createDto)).rejects.toThrow(
        'Payment method not found',
      );
    });
  });

  describe('getPaymentByReference', () => {
    it('should return payment by reference', async () => {
      const paymentWithRelations = {
        ...mockPayment,
        payment_method: { name: PaymentMethod.MOBILE_MONEY },
        currency: { name: CURRENCY.USD },
      };
      mockService.getPaymentByReference.mockResolvedValue(paymentWithRelations);

      const result = await controller.getPaymentByReference(
        mockPayment.reference_id,
      );

      expect(result).toHaveProperty('reference_id');
      expect(result).toHaveProperty('payment_method', PaymentMethod.MOBILE_MONEY);
      expect(result).toHaveProperty('currency', CURRENCY.USD);
      expect(mockService.getPaymentByReference).toHaveBeenCalledWith(
        mockPayment.reference_id,
      );
    });

    it('should handle NotFoundException when payment not found', async () => {
      const notFoundError = new Error('Payment not found');
      mockService.getPaymentByReference.mockRejectedValue(notFoundError);

      await expect(
        controller.getPaymentByReference('INVALID-REF'),
      ).rejects.toThrow('Payment not found');
    });
  });

  describe('updatePaymentStatus', () => {
    it('should update payment status', async () => {
      const updateDto: UpdatePaymentStatusDto = {
        payment_reference_id: mockPayment.reference_id,
        status: PaymentStatus.PENDING,
        provider_transaction_id: 'TXN123',
      };

      const updatedPayment = {
        ...mockPayment,
        status: PaymentStatus.PENDING,
        payment_method: { name: PaymentMethod.MOBILE_MONEY },
        currency: { name: CURRENCY.USD },
      };
      mockService.updatePaymentStatus.mockResolvedValue(updatedPayment);

      const result = await controller.updatePaymentStatus(updateDto);

      expect(result).toHaveProperty('status', PaymentStatus.PENDING);
      expect(result).toHaveProperty('payment_method', PaymentMethod.MOBILE_MONEY);
      expect(result).toHaveProperty('currency', CURRENCY.USD);
      expect(mockService.updatePaymentStatus).toHaveBeenCalledWith(updateDto);
    });

    it('should handle NotFoundException when payment not found', async () => {
      const updateDto: UpdatePaymentStatusDto = {
        payment_reference_id: 'INVALID-REF',
        status: PaymentStatus.PENDING,
      };

      const notFoundError = new Error('Payment not found');
      mockService.updatePaymentStatus.mockRejectedValue(notFoundError);

      await expect(controller.updatePaymentStatus(updateDto)).rejects.toThrow(
        'Payment not found',
      );
    });

    it('should handle BadRequestException for invalid state transition', async () => {
      const updateDto: UpdatePaymentStatusDto = {
        payment_reference_id: mockPayment.reference_id,
        status: PaymentStatus.SUCCESS,
      };

      const badRequestError = new Error('Invalid state transition');
      mockService.updatePaymentStatus.mockRejectedValue(badRequestError);

      await expect(controller.updatePaymentStatus(updateDto)).rejects.toThrow(
        'Invalid state transition',
      );
    });
  });

  describe('handleWebhook', () => {
    it('should handle webhook successfully', async () => {
      const webhookDto: WebhookDto = {
        payment_reference_id: mockPayment.reference_id,
        status: PaymentStatus.SUCCESS,
        provider_transaction_id: 'TXN123',
        timestamp: new Date().toISOString(),
      };

      const updatedPayment = {
        ...mockPayment,
        status: PaymentStatus.SUCCESS,
        provider_transaction_id: 'TXN123',
        payment_method: { name: PaymentMethod.MOBILE_MONEY },
        currency: { name: CURRENCY.USD },
      };

      mockService.handleWebhook.mockResolvedValue(updatedPayment);

      const result = await controller.handleWebhook(webhookDto);

      expect(result).toHaveProperty('status', PaymentStatus.SUCCESS);
      expect(result).toHaveProperty('payment_method', PaymentMethod.MOBILE_MONEY);
      expect(result).toHaveProperty('currency', CURRENCY.USD);
      expect(mockService.handleWebhook).toHaveBeenCalledWith(webhookDto);
    });

    it('should handle webhook with FAILED status', async () => {
      const webhookDto: WebhookDto = {
        payment_reference_id: mockPayment.reference_id,
        status: PaymentStatus.FAILED,
        provider_transaction_id: 'TXN123',
        timestamp: new Date().toISOString(),
      };

      const updatedPayment = {
        ...mockPayment,
        status: PaymentStatus.FAILED,
        provider_transaction_id: 'TXN123',
        payment_method: { name: PaymentMethod.MOBILE_MONEY },
        currency: { name: CURRENCY.USD },
      };

      mockService.handleWebhook.mockResolvedValue(updatedPayment);

      const result = await controller.handleWebhook(webhookDto);

      expect(result).toHaveProperty('status', PaymentStatus.FAILED);
      expect(mockService.handleWebhook).toHaveBeenCalledWith(webhookDto);
    });

    it('should handle NotFoundException when payment not found', async () => {
      const webhookDto: WebhookDto = {
        payment_reference_id: 'INVALID-REF',
        status: PaymentStatus.SUCCESS,
        provider_transaction_id: 'TXN123',
        timestamp: new Date().toISOString(),
      };

      const notFoundError = new Error('Payment not found');
      mockService.handleWebhook.mockRejectedValue(notFoundError);

      await expect(controller.handleWebhook(webhookDto)).rejects.toThrow(
        'Payment not found',
      );
    });

    it('should handle BadRequestException for invalid state transition', async () => {
      const webhookDto: WebhookDto = {
        payment_reference_id: mockPayment.reference_id,
        status: PaymentStatus.SUCCESS,
        provider_transaction_id: 'TXN123',
        timestamp: new Date().toISOString(),
      };

      const badRequestError = new Error('Invalid state transition');
      mockService.handleWebhook.mockRejectedValue(badRequestError);

      await expect(controller.handleWebhook(webhookDto)).rejects.toThrow(
        'Invalid state transition',
      );
    });
  });
});

