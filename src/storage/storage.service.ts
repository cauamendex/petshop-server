import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import * as sharp from 'sharp';

export interface UploadResult {
  url: string;
}

interface BucketConfig {
  bucket: string;
  cdn: string;
  accessKeyId: string;
  secretAccessKey: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Clients: Map<string, S3Client> = new Map();
  private buckets: Record<string, BucketConfig>;
  private readonly region: string;
  private readonly isProduction: boolean;

  constructor(private configService: ConfigService) {
    this.region = this.configService.get<string>('DO_SPACES_REGION') || 'nyc3';
    this.isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    
    this.buckets = this.initializeBuckets();
    this.initializeS3Clients();
  }

  private initializeBuckets(): Record<string, BucketConfig> {
    const env = this.isProduction ? 'prod' : 'staging';
    
    return {
      profile: {
        bucket: this.configService.get<string>(`DO_PROFILE_BUCKET_${env.toUpperCase()}`) || '',
        cdn: `https://${this.configService.get<string>(`DO_PROFILE_BUCKET_${env.toUpperCase()}`)}.${this.region}.cdn.digitaloceanspaces.com`,
        accessKeyId: this.configService.get<string>(`DO_SPACES_KEY`) || '',
        secretAccessKey: this.configService.get<string>(`DO_SPACES_SECRET`) || '',
      },
      pet: {
        bucket: this.configService.get<string>(`DO_PET_BUCKET_${env.toUpperCase()}`) || '',
        cdn: `https://${this.configService.get<string>(`DO_PET_BUCKET_${env.toUpperCase()}`)}.${this.region}.cdn.digitaloceanspaces.com`,
        accessKeyId: this.configService.get<string>(`DO_SPACES_KEY`) || '',
        secretAccessKey: this.configService.get<string>(`DO_SPACES_SECRET`) || '',
      },
      business: {
        bucket: this.configService.get<string>(`DO_BUSINESS_BUCKET_${env.toUpperCase()}`) || '',
        cdn: `https://${this.configService.get<string>(`DO_BUSINESS_BUCKET_${env.toUpperCase()}`)}.${this.region}.cdn.digitaloceanspaces.com`,
        accessKeyId: this.configService.get<string>(`DO_SPACES_KEY`) || '',
        secretAccessKey: this.configService.get<string>(`DO_SPACES_SECRET`) || '',
      },
    };
  }

  private initializeS3Clients(): void {
    Object.entries(this.buckets).forEach(([type, config]) => {
      if (config.accessKeyId && config.secretAccessKey) {
        const client = new S3Client({
          region: this.region,
          endpoint: `https://${this.region}.digitaloceanspaces.com`,
          credentials: {
            accessKeyId: config.accessKeyId,
            secretAccessKey: config.secretAccessKey,
          },
        });
        this.s3Clients.set(type, client);
      } else {
        this.logger.warn(`Missing credentials for bucket type: ${type}`);
      }
    });
  }

  async uploadImage({
    buffer,
    mimeType,
    type,
    folder = 'avatars',
  }: {
    buffer: Buffer;
    mimeType: string;
    type: 'profile' | 'pet' | 'business';
    folder?: string;
  }): Promise<UploadResult> {
    const bucketConfig = this.buckets[type];
    const s3Client = this.s3Clients.get(type);

    if (!bucketConfig || !s3Client) {
      throw new Error(`Invalid type or missing configuration: ${type}`);
    }

    if (!mimeType.startsWith('image/')) {
      throw new Error('Only image files are allowed');
    }

    const fileName = uuidv4();
    
    try {
      // Processar imagem otimizada (qualidade 85%, redimensiona para máximo 800x800 mantendo proporção)
      const optimizedBuffer = await this.processImage(buffer, { 
        width: 800, 
        height: 800, 
        quality: 85 
      });

      // Upload da imagem otimizada
      const imageUrl = await this.uploadToSpaces(
        s3Client, 
        bucketConfig, 
        `${folder}/${fileName}.jpg`, 
        optimizedBuffer, 
        'image/jpeg'
      );

      this.logger.log(`Successfully uploaded image for ${type}: ${fileName}`);

      return {
        url: imageUrl,
      };
    } catch (error) {
      this.logger.error(`Failed to upload image for ${type}:`, error);
      throw new Error(`Failed to upload image: ${error.message}`);
    }
  }

  private async processImage(
    buffer: Buffer,
    options: {
      width?: number;
      height?: number;
      quality?: number;
    }
  ): Promise<Buffer> {
    let pipeline = sharp(buffer);

    if (options.width || options.height) {
      pipeline = pipeline.resize(options.width, options.height, {
        fit: 'inside', // Mantém proporção dentro dos limites
        withoutEnlargement: true, // Não aumenta imagens pequenas
      });
    }

    return pipeline
      .jpeg({ quality: options.quality || 80 })
      .toBuffer();
  }

  private async uploadToSpaces(
    s3Client: S3Client,
    bucketConfig: BucketConfig,
    key: string,
    buffer: Buffer,
    contentType: string
  ): Promise<string> {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucketConfig.bucket,
        Key: key,
        Body: buffer,
        ACL: 'public-read',
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000', // Cache por 1 ano
      }),
    );

    return `${bucketConfig.cdn}/${key}`;
  }

  async deleteImage(url: string, type: 'profile' | 'pet' | 'business'): Promise<void> {
    const bucketConfig = this.buckets[type];
    const s3Client = this.s3Clients.get(type);

    if (!bucketConfig || !s3Client) {
      throw new Error(`Invalid type or missing configuration: ${type}`);
    }

    try {
      // Extrair key da URL
      const key = url.replace(`${bucketConfig.cdn}/`, '');
      
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: bucketConfig.bucket,
          Key: key,
        }),
      );

      this.logger.log(`Successfully deleted image: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to delete image:`, error);
      throw new Error(`Failed to delete image: ${error.message}`);
    }
  }

  // Método para compatibilidade com código existente
  async uploadFile({
    buffer,
    mimeType,
    type,
  }: {
    buffer: Buffer;
    mimeType: string;
    type: 'profile' | 'pet' | 'business';
  }): Promise<string> {
    const result = await this.uploadImage({ buffer, mimeType, type });
    return result.url; // Retorna URL da imagem otimizada
  }
}
