export declare function signToken(password: string, maxAgeSeconds: number, now?: number): Promise<string>;
export declare function verifyToken(token: string, password: string, now?: number): Promise<boolean>;
/** Compares digests in full, so the time taken says nothing about the password. */
export declare function passwordsMatch(submitted: string, expected: string): Promise<boolean>;
