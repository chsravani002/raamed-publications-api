import { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Basic role guard for local flow testing.
 * Expects header `x-user-role: admin`.
 * Replace with verified JWT claims (e.g. `@fastify/jwt`) in production.
 */
export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const roleHeader = request.headers['x-user-role'];
  const role = Array.isArray(roleHeader) ? roleHeader[0] : roleHeader;

  if (!role || role.trim().toLowerCase() !== 'admin') {
    reply.code(403).send({
      success: false,
      message: 'Forbidden: Admin role required',
    });
  }
}
