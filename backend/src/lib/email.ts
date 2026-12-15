import { Resend } from "resend";
import { getEnv } from "@/lib/env";

export type EmailMessage = { to: string; subject: string; text: string };
export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export class ResendEmailProvider implements EmailProvider {
  async send(message: EmailMessage): Promise<void> {
    const env = getEnv();
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      throw new Error("Email delivery is not configured");
    }
    const resend = new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.EMAIL_FROM, ...message });
    if (error) throw new Error(`Email delivery failed: ${error.message}`);
  }
}

export const emailProvider: EmailProvider = new ResendEmailProvider();
