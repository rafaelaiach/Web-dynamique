// Extension "E-mail sent": opens the phone's mail app with the recipient, subject and
// message already written (a mailto: link through React Native's Linking). The user only
// has to press Send. No account or server is needed.

import { Linking } from 'react-native';

/** Builds the mailto: link. Exported so the tests can check it. */
export function buildMailto(to, subject, body) {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export async function sendEmail(to, subject, body) {
  if (!to) throw new Error('No email address for this person');
  try {
    await Linking.openURL(buildMailto(to, subject, body));
  } catch {
    throw new Error('No mail app is set up on this phone.');
  }
}

// Ready-made messages, so the email is useful without typing.
export const templates = {
  enquiry: (property, from) => ({
    subject: `City Estate: question about ${property.title}`,
    body: `Hello,\n\nI am interested in ${property.title} (${property.address_line}, ${property.city} ${property.postcode}).\n\n\n\nKind regards,\n${from.fullName}`,
  }),
  decision: (property, kind, status, buyerName, from) => ({
    subject: `City Estate: your ${kind} for ${property.title}`,
    body: `Hello ${buyerName},\n\nYour ${kind} for ${property.title} has been ${status}.\n\nKind regards,\n${from.fullName}`,
  }),
};
