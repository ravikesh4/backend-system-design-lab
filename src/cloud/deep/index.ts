import type { Lab } from '../../engine/types';
import { dynamoLab, route53Lab, sqsLab } from './ddb-sqs-r53';
import { iamLab, s3Lab, vpcLab } from './s3-iam-vpc';

/** Hands-on labs with real logic, keyed by service id. */
export const DEEP_LABS: Record<string, Lab> = {
  s3: s3Lab,
  iam: iamLab,
  vpc: vpcLab,
  dynamodb: dynamoLab,
  sqs: sqsLab,
  route53: route53Lab,
};
