import { apiRequest } from './client';

export const authApi = {
  login: async (identifier, password) => {
    return apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: identifier,
        username: identifier,
        identifier,
        password,
      }),
    });
  },

  register: async (...args) => {
    const userData = args[0];
    // Accepts either individual arguments or an object
    const payload = typeof userData === 'string'
      ? { name: args[0], email: args[1], password: args[2], role: args[3] || 'USER' }
      : userData;

    return apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginWithGoogle: async (googlePayload) => {
    return apiRequest('/auth/google', {
      method: 'POST',
      body: JSON.stringify(googlePayload),
    });
  },

  getMe: async () => {
    return apiRequest('/auth/me', {
      method: 'GET',
    });
  },
};

export default authApi;
