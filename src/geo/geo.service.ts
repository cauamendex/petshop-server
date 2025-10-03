import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosError } from 'axios';

interface LocationIQResponse {
  lat: string;
  lon: string;
  display_name: string;
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  async getCoordsFromAddress(
    address: string,
  ): Promise<{ lat: string; lon: string; displayName?: string }> {
    const apiKey = process.env.LOCATIONIQ_KEY;
    if (!apiKey) {
      throw new Error('LocationIQ API key is not set');
    }

    try {
      const response = await axios.get<LocationIQResponse[]>(
        'https://us1.locationiq.com/v1/search',
        {
          params: {
            key: apiKey,
            q: address,
            format: 'json',
          },
        },
      );

      const result = response.data[0];
      return {
        lat: result.lat,
        lon: result.lon,
        displayName: result.display_name,
      };
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      const msg =
        axiosError.response?.data || axiosError.message || 'Erro desconhecido';
      this.logger.error('Erro ao buscar coordenadas:', msg);
      throw new Error(`Erro ao buscar coordenadas: ${msg as string}`);
    }
  }
}
