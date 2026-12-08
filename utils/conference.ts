export { conferenceDays } from '../backend/src/services/conference-2027';

export const conference = {
  year: 2027,
  dates: 'April 12–14, 2027',
  city: 'League City, Texas',
  venue: 'South Shore Harbour Resort & Conference Center',
  address: '2500 South Shore Boulevard',
  postal: 'League City, TX 77573',
  wifi: 'Check with the registration desk for Wi-Fi details.',
};

export function conferenceDayLabel(day: string) {
  return `April ${Number(day.slice(-2))}`;
}
