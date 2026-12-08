import type { App } from '../index.js';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { eq } from 'drizzle-orm';
import { user } from '../db/auth-schema.js';
import { requireConferenceAuth } from '../services/conference-auth.js';

export function registerRegistrationRoutes(app: App) {
  /**
   * POST /api/registration/upload-profile-image - Upload profile image (requires authentication)
   */
  app.fastify.post(
    '/api/registration/upload-profile-image',
    {
      schema: {
        description: 'Upload profile image for authenticated user',
        tags: ['registration'],
        response: {
          200: {
            type: 'object',
            properties: {
              imageUrl: { type: 'string' },
            },
          },
          401: {
            type: 'object',
            properties: {
              error: { type: 'string' },
            },
          },
          400: {
            type: 'object',
            properties: {
              error: { type: 'string' },
            },
          },
        },
      },
    },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const requireAuth = requireConferenceAuth(app);
      const session = await requireAuth(request, reply);
      if (!session) return;

      const userId = session.user.id;

      app.logger.info({ userId }, 'Uploading profile image');

      try {
        // Get the file from multipart form data
        const data = await request.file();
        if (!data) {
          app.logger.warn({ userId }, 'No image file provided');
          return reply.status(400).send({
            error: 'Image file is required',
          });
        }

        const file = data;
        const filename = file.filename;
        const buffer = await file.toBuffer();

        app.logger.info({ userId, filename, size: buffer.length }, 'Processing image file');

        // Check file size (10MB limit)
        const maxSize = 10 * 1024 * 1024;
        if (buffer.length > maxSize) {
          app.logger.warn({ userId, size: buffer.length }, 'Image file too large');
          return reply.status(400).send({
            error: 'Image file must be less than 10MB',
          });
        }

        // Validate file type
        const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowedMimes.includes(file.mimetype)) {
          app.logger.warn({ userId, mimetype: file.mimetype }, 'Invalid image file type');
          return reply.status(400).send({
            error: 'Only JPEG, PNG, WebP, and GIF images are allowed',
          });
        }

        // Upload to storage
        const timestamp = Date.now();
        const storagePath = `profile-photos/${userId}/${timestamp}-${filename}`;

        const uploadedKey = await app.storage.upload(storagePath, buffer);

        app.logger.info({ userId, storagePath }, 'Image uploaded to storage');

        // Get signed URL for the image
        const { url: imageUrl } = await app.storage.getSignedUrl(uploadedKey);

        // Update user's image field in database
        await app.db
          .update(user)
          .set({ image: uploadedKey })
          .where(eq(user.id, userId));

        app.logger.info({ userId }, 'User image field updated in database');

        app.logger.info({ userId }, 'Profile image upload completed successfully');

        return {
          imageUrl,
        };
      } catch (error) {
        app.logger.error(
          { err: error, userId },
          'Failed to upload profile image'
        );
        throw error;
      }
    }
  );
}
