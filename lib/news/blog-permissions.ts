/**
 * Blog write access is a User flag, not a Role.
 * Tenant Admin / Developer do not imply canPublishBlog.
 */

export function canPublishBlog(user: {
  canPublishBlog?: boolean | null;
}): boolean {
  return user.canPublishBlog === true;
}
