import { getConferenceSessions, getConferenceSpeakers, getConferencePorts, getConferenceExhibitors } from './conference-2027.js';

import {
  fetchAirtableRecords,
  TABLES,
  type AirtableRecord,
  type SponsorFields,
  type AnnouncementFields,
} from '../utils/airtable.js';

interface CacheData<T> {
  records: T[];
  lastUpdated: Date;
}

interface CacheStatus {
  lastUpdated: string | null;
  isRefreshing: boolean;
  tables: Record<string, number>;
}

class AirtableCache {
  private sessionCache: CacheData<Awaited<ReturnType<typeof getConferenceSessions>>[number]> | null = null;
  private speakerCache: CacheData<Awaited<ReturnType<typeof getConferenceSpeakers>>[number]> | null = null;
  private portCache: CacheData<Awaited<ReturnType<typeof getConferencePorts>>[number]> | null = null;
  private exhibitorCache: CacheData<Awaited<ReturnType<typeof getConferenceExhibitors>>[number]> | null = null;
  private sponsorCache: CacheData<AirtableRecord<SponsorFields>> | null = null;
  private announcementCache: CacheData<AirtableRecord<AnnouncementFields>> | null = null;

  private isRefreshing = false;
  private refreshInterval: NodeJS.Timeout | null = null;
  private logger: any = null;

  setLogger(logger: any) {
    this.logger = logger;
  }

  /**
   * Initialize cache and start auto-refresh
   */
  async initialize() {
    if (!this.logger) {
      console.log('[AirtableCache] Initializing without logger');
    } else {
      this.logger.info('Initializing Airtable cache');
    }

    // Perform initial cache population
    await this.refresh();

    // Start hourly refresh
    this.refreshInterval = setInterval(async () => {
      await this.refresh();
    }, 60 * 60 * 1000); // 1 hour

    if (this.logger) {
      this.logger.info('Airtable cache initialized with hourly refresh');
    }
  }

  /**
   * Refresh all caches from Airtable
   */
  private async refresh() {
    if (this.isRefreshing) {
      if (this.logger) {
        this.logger.debug('Cache refresh already in progress, skipping');
      }
      return;
    }

    this.isRefreshing = true;

    if (this.logger) {
      this.logger.info('Starting Airtable cache refresh');
    }

    try {
      // Fetch all tables in parallel
      const [sessions, speakers, ports, exhibitors, sponsors, announcements] =
        await Promise.allSettled([
          this.fetchSessions(),
          this.fetchSpeakers(),
          this.fetchPorts(),
          this.fetchExhibitors(),
          this.fetchSponsors(),
          this.fetchAnnouncements(),
        ]);

      // Update caches with successful results
      if (sessions.status === 'fulfilled') {
        this.sessionCache = { records: sessions.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: sessions.reason }, 'Failed to fetch sessions');
      }

      if (speakers.status === 'fulfilled') {
        this.speakerCache = { records: speakers.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: speakers.reason }, 'Failed to fetch speakers');
      }

      if (ports.status === 'fulfilled') {
        this.portCache = { records: ports.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: ports.reason }, 'Failed to fetch ports');
      }

      if (exhibitors.status === 'fulfilled') {
        this.exhibitorCache = { records: exhibitors.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: exhibitors.reason }, 'Failed to fetch exhibitors');
      }

      if (sponsors.status === 'fulfilled') {
        this.sponsorCache = { records: sponsors.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: sponsors.reason }, 'Failed to fetch sponsors');
      }

      if (announcements.status === 'fulfilled') {
        this.announcementCache = { records: announcements.value, lastUpdated: new Date() };
      } else if (this.logger) {
        this.logger.warn({ error: announcements.reason }, 'Failed to fetch announcements');
      }

      if (this.logger) {
        this.logger.info(
          {
            sessions: this.sessionCache?.records.length || 0,
            speakers: this.speakerCache?.records.length || 0,
            ports: this.portCache?.records.length || 0,
            exhibitors: this.exhibitorCache?.records.length || 0,
            sponsors: this.sponsorCache?.records.length || 0,
            announcements: this.announcementCache?.records.length || 0,
          },
          'Airtable cache refresh completed'
        );
      }
    } catch (error) {
      if (this.logger) {
        this.logger.error({ err: error }, 'Unexpected error during cache refresh');
      }
    } finally {
      this.isRefreshing = false;
    }
  }

  private fetchSessions() {
    return getConferenceSessions();
  }

  private fetchSpeakers() {
    return getConferenceSpeakers();
  }

  private fetchPorts() {
    return getConferencePorts();
  }

  private fetchExhibitors() {
    return getConferenceExhibitors();
  }

  private async fetchSponsors(): Promise<AirtableRecord<SponsorFields>[]> {
    const data = await fetchAirtableRecords<SponsorFields>(TABLES.SPONSORS, {
      logger: this.logger,
    });
    return data.records;
  }

  private async fetchAnnouncements(): Promise<AirtableRecord<AnnouncementFields>[]> {
    const data = await fetchAirtableRecords<AnnouncementFields>(TABLES.ANNOUNCEMENTS, {
      logger: this.logger,
    });
    return data.records;
  }

  /**
   * Get cached sponsors
   */
  getSponsors(): AirtableRecord<SponsorFields>[] {
    return this.sponsorCache?.records || [];
  }

  /**
   * Get cached announcements
   */
  getAnnouncements(): AirtableRecord<AnnouncementFields>[] {
    return this.announcementCache?.records || [];
  }

  /**
   * Get cache status
   */
  getStatus(): CacheStatus {
    return {
      lastUpdated: this.sessionCache?.lastUpdated?.toISOString() || null,
      isRefreshing: this.isRefreshing,
      tables: {
        sessions: this.sessionCache?.records.length || 0,
        speakers: this.speakerCache?.records.length || 0,
        ports: this.portCache?.records.length || 0,
        exhibitors: this.exhibitorCache?.records.length || 0,
        sponsors: this.sponsorCache?.records.length || 0,
        announcements: this.announcementCache?.records.length || 0,
      },
    };
  }

  /**
   * Destroy cache and stop refresh
   */
  destroy() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
    if (this.logger) {
      this.logger.info('Airtable cache destroyed');
    }
  }
}

export const airtableCache = new AirtableCache();
