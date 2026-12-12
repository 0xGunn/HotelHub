/**
 * The signed-in operator. Phase 1 has no authentication, so this is a fixed
 * demo profile; Phase 2 replaces it with the session returned by the backend.
 */
export const CURRENT_USER = {
  name: 'Nguyễn Minh Anh',
  /** Used in the greeting — the given name only. */
  givenName: 'Minh Anh',
  role: 'Hotel Manager',
  email: 'minh.anh@hotelhub.demo',
  property: 'HotelHub Riverside, Đà Nẵng',
} as const
