import {type Fields, fieldsOf, textIn} from './laravel-request.js';

/** The ways to confirm, by the server's names. */
export const Way = {passkey: 'passkey', app: 'app', recoveryCode: 'recovery_code', email: 'email'} as const;

export type Way = typeof Way[keyof typeof Way];

/** What the server says about the account's proof when the window asks. */
export interface ProofState {
    isGiven: boolean;
    /** Strongest first. */
    ways: Way[];
    email: EmailState | null;
}

/** The mailbox a code goes to. */
export interface EmailState {
    /** Masked by the server. */
    address: string;
    isReachable: boolean;
    /** A code is out and still works. */
    isSent: boolean;
    resendIn: number;
}

/** Null when the answer is no state: the form then goes, and the server decides. */
export function proofStateOf(fields: Fields): ProofState | null {
    const {is_given: isGiven, methods} = fields;

    if (typeof isGiven !== 'boolean' || !Array.isArray(methods)) {
        return null;
    }

    return {
        isGiven,
        ways: methods.filter(isWay),
        email: emailStateOf(fieldsOf(fields.email)),
    };
}

/** Until another code can be mailed, in seconds. */
export function resendIn(fields: Fields): number {
    return typeof fields.resend_in === 'number' ? fields.resend_in : 0;
}

// A way of a newer server is not offered: the window has no form for it.
function isWay(name: unknown): name is Way {
    return Object.values<unknown>(Way).includes(name);
}

function emailStateOf(fields: Fields | undefined): EmailState | null {
    return fields === undefined ? null : {
        address: textIn(fields, 'address') ?? '',
        isReachable: fields.is_reachable === true,
        isSent: fields.is_sent === true,
        resendIn: resendIn(fields),
    };
}
