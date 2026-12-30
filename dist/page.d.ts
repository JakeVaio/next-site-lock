export interface PageOptions {
    /** Browser tab title. */
    title?: string;
    heading?: string;
    message?: string;
    buttonLabel?: string;
    passwordLabel?: string;
    /** Image above the heading. A path on your site must also be in publicPaths. */
    logo?: {
        src: string;
        alt: string;
        width?: number;
    };
    /** Button and focus colour. Any CSS colour. */
    accent?: string;
    /** The page's language. Default "en". */
    lang?: string;
}
export interface PageProps {
    /** What went wrong with the last attempt, or null. */
    error: string | null;
    /** The name the password input must have. */
    fieldName: string;
}
export declare function escapeHtml(value: string): string;
export declare function renderDefaultPage({ error, fieldName }: PageProps, { title, heading, message, buttonLabel, passwordLabel, logo, accent, lang, }?: PageOptions): string;
