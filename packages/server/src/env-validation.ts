// Environment variable validation utilities

interface EnvVarConfig {
  name: string;
  required: boolean;
  description: string;
}

const ENV_VARS: EnvVarConfig[] = [
  // Database
  { name: 'DATABASE_URL', required: true, description: 'PostgreSQL database connection string' },
  
  // Authentication
  { name: 'BETTER_AUTH_SECRET', required: true, description: 'Secret key for Better Auth' },
  { name: 'BETTER_AUTH_URL', required: false, description: 'Base URL for Better Auth' },
  
  // Provider APIs
  { name: 'A1TOPUP_API_TOKEN', required: false, description: 'A1TopUp API token (preferred over username/password)' },
  { name: 'A1TOPUP_USERNAME', required: false, description: 'A1TopUp API username (legacy; unused when A1TOPUP_API_TOKEN is set)' },
  { name: 'A1TOPUP_PASSWORD', required: false, description: 'A1TopUp API password (legacy; unused when A1TOPUP_API_TOKEN is set)' },
  { name: 'REALROBO_API_TOKEN', required: false, description: 'RealRobo API token' },
  {
    name: 'REALROBO_AMAZON_LAPU_ID',
    required: false,
    description: 'Optional: pin the Amazon (17) lapu_id. Unset = auto (scan all Amazon lapus, RealRobo picks one)',
  },
  {
    name: 'REALROBO_MIN_LAPU_BALANCE',
    required: false,
    description:
      'Fall back from the primary wallet (Airtel Money 11 by default) to the other wallet when its lapu balance drops below this (default 200; REALROBO_AMAZON_MIN_LAPU_BALANCE still honoured)',
  },
  {
    name: 'REALROBO_WALLET_OPERATOR_ID',
    required: false,
    description:
      'RealRobo primary wallet lapu for sub-operator routing: 11 = Airtel Money (default), 17 = Amazon (used as fallback when the primary lapu is low)',
  },
  {
    name: 'REALROBO_AIRTEL_MONEY_SUB_OPERATOR_ID',
    required: false,
    description:
      'Optional override for RealRobo sub_operator_id on Airtel Money lapu (11); default uses biller codes in realrobo-sub-operators.ts',
  },
  {
    name: 'REALROBO_LAPU_ID',
    required: false,
    description: 'Optional: pin the Airtel Money (11) lapu_id. Unset = auto (scan all Airtel Money lapus, RealRobo picks one)',
  },
  { name: 'MROBOTICS_API_TOKEN', required: false, description: 'MRobotics API token' },
  { name: 'ROBOTICEXCHANGE_MEMBER_ID', required: false, description: 'Robotic Exchange API member ID' },
  { name: 'ROBOTICEXCHANGE_API_PASSWORD', required: false, description: 'Robotic Exchange API password' },
  { name: 'PLANAPI_USER_ID', required: false, description: 'planapi.in ApiUserID (operator/circle lookup)' },
  { name: 'PLANAPI_API_PASSWORD', required: false, description: 'planapi.in ApiPassword (operator/circle lookup)' },
  { name: 'PLANAPI_TOKEN_ID', required: false, description: 'planapi.in TokenID (ekyc/aadhaar verification)' },
  { name: 'PLANAPI_API_MODE', required: false, description: 'planapi.in ApiMode (0 = test, 1 = live)' },
  
  // Application
  { name: 'NODE_ENV', required: false, description: 'Node environment (development/production)' },
];

export function validateEnvironmentVariables(): void {
  const missing: string[] = [];
  const warnings: string[] = [];

  for (const envVar of ENV_VARS) {
    const value = process.env[envVar.name];
    
    if (envVar.required && !value) {
      missing.push(envVar.name);
    } else if (!envVar.required && !value) {
      warnings.push(`${envVar.name} (${envVar.description})`);
    }
  }

  if (missing.length > 0) {
    const errorMessage = `Missing required environment variables:\n${missing.map(name => `- ${name}`).join('\n')}`;
    throw new Error(errorMessage);
  }

  if (warnings.length > 0) {
    console.warn(`Optional environment variables not set:\n${warnings.map(name => `- ${name}`).join('\n')}`);
  }
}

function hasA1TopupCredentials(): boolean {
  return Boolean(
    process.env.A1TOPUP_API_TOKEN?.trim() ||
      (process.env.A1TOPUP_USERNAME && process.env.A1TOPUP_PASSWORD),
  );
}

export type LiveProvider = 'A1TOPUP' | 'REALROBO' | 'JIOPOSLITE' | 'MROBOTICS' | 'ROBOTICEXCHANGE';

export function validateProviderCredentials(
  provider: LiveProvider | 'TEST'
): void {
  if (provider === 'TEST') {
    return;
  }

  switch (provider) {
    case 'A1TOPUP':
      if (!hasA1TopupCredentials()) {
        throw new Error('A1TopUp credentials not configured. Set A1TOPUP_API_TOKEN (or legacy A1TOPUP_USERNAME and A1TOPUP_PASSWORD).');
      }
      break;
    case 'REALROBO':
      if (!process.env.REALROBO_API_TOKEN) {
        throw new Error('RealRobo API token not configured. Set REALROBO_API_TOKEN environment variable.');
      }
      break;
    case 'JIOPOSLITE':
      if (!process.env.JIOPOSLITE_API_TOKEN && !process.env.REALROBO_API_TOKEN) {
        throw new Error('Jio Pos Lite credentials not configured. Set JIOPOSLITE_API_TOKEN or REALROBO_API_TOKEN environment variable.');
      }
      break;
    case 'MROBOTICS':
      if (!process.env.MROBOTICS_API_TOKEN) {
        throw new Error('MRobotics API token not configured. Set MROBOTICS_API_TOKEN environment variable.');
      }
      break;
    case 'ROBOTICEXCHANGE':
      if (!process.env.ROBOTICEXCHANGE_MEMBER_ID || !process.env.ROBOTICEXCHANGE_API_PASSWORD) {
        throw new Error('Robotic Exchange credentials not configured. Set ROBOTICEXCHANGE_MEMBER_ID and ROBOTICEXCHANGE_API_PASSWORD environment variables.');
      }
      break;
  }
}

export function getAvailableProviders(): LiveProvider[] {
  const providers: LiveProvider[] = [];
  
  if (hasA1TopupCredentials()) {
    providers.push('A1TOPUP');
  }
  
  if (process.env.REALROBO_API_TOKEN) {
    providers.push('REALROBO');
  }

  if (process.env.JIOPOSLITE_API_TOKEN || process.env.REALROBO_API_TOKEN) {
    providers.push('JIOPOSLITE');
  }
  
  if (process.env.MROBOTICS_API_TOKEN) {
    providers.push('MROBOTICS');
  }

  if (process.env.ROBOTICEXCHANGE_MEMBER_ID && process.env.ROBOTICEXCHANGE_API_PASSWORD) {
    providers.push('ROBOTICEXCHANGE');
  }
  
  return providers;
}
