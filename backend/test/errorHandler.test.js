import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { ApiError } from '../src/utils/apiError.js';

const invokeErrorHandler = (error) => {
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  errorHandler(error, { method: 'GET', path: '/api/test' }, response, () => {});
  return response;
};

test('hides unexpected backend error details and includes a trace ID', () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = invokeErrorHandler(new Error('database password and SQL query'));
    assert.equal(response.statusCode, 500);
    assert.equal(response.body.message, 'Something went wrong. Please try again.');
    assert.match(response.body.errorId, /^[0-9a-f-]{36}$/);
    assert.equal(JSON.stringify(response.body).includes('database password'), false);
    assert.equal('stack' in response.body, false);
  } finally {
    console.error = originalError;
  }
});

test('translates known Prisma errors into safe user-facing messages', () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = invokeErrorHandler({ code: 'P2025', message: 'Prisma internal details' });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.message, 'The requested record could not be found.');
    assert.equal(JSON.stringify(response.body).includes('Prisma internal details'), false);
  } finally {
    console.error = originalError;
  }
});

test('keeps intentional API errors while omitting submitted validation values', () => {
  const response = invokeErrorHandler(new ApiError(422, 'Please check the information provided.', [
    { path: 'phone', msg: 'Invalid phone number', value: 'sensitive-input' }
  ]));
  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.body, {
    message: 'Please check the information provided.',
    details: [{ field: 'phone', message: 'Invalid phone number' }]
  });
  assert.equal(JSON.stringify(response.body).includes('sensitive-input'), false);
});
