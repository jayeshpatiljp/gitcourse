import * as cdk from "aws-cdk-lib";
import { Construct } from "constructs";
import * as path from "path";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as kms from "aws-cdk-lib/aws-kms";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import * as rds from "aws-cdk-lib/aws-rds";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import * as sqs from "aws-cdk-lib/aws-sqs";

interface PlatformStackProps extends cdk.StackProps {
  environmentName: string;
  alertEmail?: string;
}

export class GlobalKnowledgeArenaStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PlatformStackProps) {
    super(scope, id, props);

    const envName = props.environmentName;
    const key = new kms.Key(this, "PlatformKey", {
      alias: `alias/gka-${envName}`,
      description: "Encryption key for Global Knowledge Arena staging resources",
      enableKeyRotation: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const vpc = new ec2.Vpc(this, "PlatformVpc", {
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        { name: "public", subnetType: ec2.SubnetType.PUBLIC, mapPublicIpOnLaunch: false },
        { name: "app", subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
        { name: "database", subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      ],
    });

    const apiSecurityGroup = new ec2.SecurityGroup(this, "ApiTaskSecurityGroup", {
      vpc,
      description: "Security group reserved for API and worker tasks",
      allowAllOutbound: true,
    });

    const databaseSecurityGroup = new ec2.SecurityGroup(this, "DatabaseSecurityGroup", {
      vpc,
      description: "PostgreSQL accepts traffic only from application tasks",
      allowAllOutbound: false,
    });
    databaseSecurityGroup.addIngressRule(apiSecurityGroup, ec2.Port.tcp(5432), "Application tasks only");

    const databaseSecret = new secretsmanager.Secret(this, "DatabaseCredentials", {
      secretName: `gka/${envName}/postgres`,
      description: "Generated PostgreSQL credentials; never commit or print this secret",
      encryptionKey: key,
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: "gka_app" }),
        generateStringKey: "password",
        passwordLength: 32,
        excludePunctuation: true,
      },
    });

    const database = new rds.DatabaseInstance(this, "Postgres", {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.of("16.16", "16") }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.BURSTABLE4_GRAVITON, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [databaseSecurityGroup],
      credentials: rds.Credentials.fromSecret(databaseSecret),
      databaseName: "global_knowledge_arena",
      allocatedStorage: 20,
      maxAllocatedStorage: 50,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      storageEncryptionKey: key,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: cdk.Duration.days(1),
      deleteAutomatedBackups: true,
      deletionProtection: false,
      autoMinorVersionUpgrade: true,
      cloudwatchLogsExports: ["postgresql"],
      cloudwatchLogsRetention: cdk.aws_logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const userPool = new cognito.UserPool(this, "PlayerUserPool", {
      userPoolName: `gka-${envName}-players`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
      },
      passwordPolicy: {
        minLength: 12,
        requireDigits: true,
        requireLowercase: true,
        requireUppercase: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    const userPoolClient = userPool.addClient("WebClient", {
      userPoolClientName: `gka-${envName}-web`,
      authFlows: { userSrp: true },
      preventUserExistenceErrors: true,
      accessTokenValidity: cdk.Duration.minutes(15),
      idTokenValidity: cdk.Duration.minutes(15),
      refreshTokenValidity: cdk.Duration.days(7),
      enableTokenRevocation: true,
    });

    const deadLetterQueue = new sqs.Queue(this, "JobsDlq", {
      queueName: `gka-${envName}-jobs-dlq`,
      encryption: sqs.QueueEncryption.KMS,
      encryptionMasterKey: key,
      retentionPeriod: cdk.Duration.days(14),
    });

    const jobsQueue = new sqs.Queue(this, "JobsQueue", {
      queueName: `gka-${envName}-jobs`,
      encryption: sqs.QueueEncryption.KMS,
      encryptionMasterKey: key,
      visibilityTimeout: cdk.Duration.seconds(120),
      retentionPeriod: cdk.Duration.days(4),
      deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: 5 },
    });

    const mediaBucket = new s3.Bucket(this, "QuestionMedia", {
      bucketName: undefined,
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: key,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: cdk.Duration.days(30) }],
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    new budgets.CfnBudget(this, "MonthlyCostBudget", {
      budget: {
        budgetName: `gka-${envName}-monthly-hard-cap`,
        budgetLimit: { amount: 200, unit: "USD" },
        timeUnit: "MONTHLY",
        budgetType: "COST",
      },
      notificationsWithSubscribers: props.alertEmail ? [100, 150, 180, 200].map((amount) => ({
        notification: {
          notificationType: "ACTUAL",
          comparisonOperator: "GREATER_THAN",
          threshold: amount,
          thresholdType: "ABSOLUTE_VALUE",
        },
        subscribers: props.alertEmail
          ? [{ address: props.alertEmail, subscriptionType: "EMAIL" }]
          : [],
      })) : [],
    });

    const lambdaEnv = {
      DATABASE_SECRET_ARN: databaseSecret.secretArn,
      DATABASE_HOST: database.dbInstanceEndpointAddress,
      DATABASE_NAME: "global_knowledge_arena",
      JOBS_QUEUE_URL: jobsQueue.queueUrl,
      COGNITO_USER_POOL_ID: userPool.userPoolId,
      COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
      MEDIA_BUCKET: mediaBucket.bucketName,
    };

    const apiFn = new lambda.Function(this, "ApiFunction", {
      functionName: `gka-${envName}-api`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../lambda/dist/api")),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [apiSecurityGroup],
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: lambdaEnv,
    });

    const migrateFn = new lambda.Function(this, "MigrateFunction", {
      functionName: `gka-${envName}-migrate`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../lambda/dist/migrate")),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [apiSecurityGroup],
      timeout: cdk.Duration.seconds(120),
      memorySize: 512,
      environment: lambdaEnv,
    });

    const workerFn = new lambda.Function(this, "WorkerFunction", {
      functionName: `gka-${envName}-worker`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../lambda/dist/worker")),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      securityGroups: [apiSecurityGroup],
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
      environment: lambdaEnv,
    });

    databaseSecret.grantRead(apiFn);
    databaseSecret.grantRead(migrateFn);
    databaseSecret.grantRead(workerFn);
    key.grantDecrypt(apiFn);
    key.grantDecrypt(migrateFn);
    key.grantDecrypt(workerFn);
    jobsQueue.grantSendMessages(apiFn);
    workerFn.addEventSource(new SqsEventSource(jobsQueue, { batchSize: 10 }));

    const httpApi = new apigwv2.HttpApi(this, "ArenaHttpApi", {
      apiName: `gka-${envName}-api`,
      corsPreflight: {
        allowHeaders: ["content-type", "authorization", "x-player-id", "x-country-code"],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: ["*"],
      },
    });

    httpApi.addRoutes({
      path: "/{proxy+}",
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST, apigwv2.HttpMethod.OPTIONS],
      integration: new HttpLambdaIntegration("ApiIntegration", apiFn),
    });

    new cdk.CfnOutput(this, "ApiEndpoint", { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, "MigrateFunctionName", { value: migrateFn.functionName });
    new cdk.CfnOutput(this, "VpcId", { value: vpc.vpcId });
    new cdk.CfnOutput(this, "DatabaseEndpoint", { value: database.dbInstanceEndpointAddress });
    new cdk.CfnOutput(this, "DatabaseSecretArn", { value: databaseSecret.secretArn });
    new cdk.CfnOutput(this, "DatabaseSecurityGroupId", { value: databaseSecurityGroup.securityGroupId });
    new cdk.CfnOutput(this, "ApiSecurityGroupId", { value: apiSecurityGroup.securityGroupId });
    new cdk.CfnOutput(this, "CognitoUserPoolId", { value: userPool.userPoolId });
    new cdk.CfnOutput(this, "CognitoClientId", { value: userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, "JobsQueueUrl", { value: jobsQueue.queueUrl });
    new cdk.CfnOutput(this, "JobsDlqUrl", { value: deadLetterQueue.queueUrl });
    new cdk.CfnOutput(this, "QuestionMediaBucket", { value: mediaBucket.bucketName });

    cdk.Tags.of(this).add("Project", "GlobalKnowledgeArena");
    cdk.Tags.of(this).add("Environment", envName);
    cdk.Tags.of(this).add("CostCenter", "GKA");
  }
}
