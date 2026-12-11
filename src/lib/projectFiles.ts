import pomXml from '../../pom.xml?raw';
import readmeMd from '../../README.md?raw';
import gitignoreRaw from '../../.gitignore?raw';
import ciYml from '../../.github/workflows/ci.yml?raw';
import clinicProperties from '../../src/main/resources/clinic.properties?raw';
import appJava from '../../src/main/java/com/hospital/booking/HospitalBookingApplication.java?raw';
import configJava from '../../src/main/java/com/hospital/booking/BookingConfig.java?raw';
import timingJava from '../../src/main/java/com/hospital/booking/TimingReport.java?raw';
import exceptionJava from '../../src/main/java/com/hospital/booking/BookingValidationException.java?raw';
import loggerJava from '../../src/main/java/com/hospital/booking/BookingDiagnosticLogger.java?raw';
import requestJava from '../../src/main/java/com/hospital/booking/AppointmentRequest.java?raw';
import recordJava from '../../src/main/java/com/hospital/booking/AppointmentRecord.java?raw';
import schedulerJava from '../../src/main/java/com/hospital/booking/AppointmentScheduler.java?raw';
import testJava from '../../src/test/java/com/hospital/booking/HospitalBookingTest.java?raw';

export interface ProjectSourceFile {
  path: string;
  label: string;
  category: 'Java Source' | 'Configuration & Build' | 'Tests & CI' | 'Documentation';
  language: string;
  content: string;
}

export const PROJECT_SOURCE_FILES: ProjectSourceFile[] = [
  {
    path: 'pom.xml',
    label: 'pom.xml',
    category: 'Configuration & Build',
    language: 'xml',
    content: pomXml,
  },
  {
    path: 'src/main/resources/clinic.properties',
    label: 'clinic.properties',
    category: 'Configuration & Build',
    language: 'properties',
    content: clinicProperties,
  },
  {
    path: 'src/main/java/com/hospital/booking/HospitalBookingApplication.java',
    label: 'HospitalBookingApplication.java',
    category: 'Java Source',
    language: 'java',
    content: appJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/AppointmentScheduler.java',
    label: 'AppointmentScheduler.java',
    category: 'Java Source',
    language: 'java',
    content: schedulerJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/BookingConfig.java',
    label: 'BookingConfig.java',
    category: 'Java Source',
    language: 'java',
    content: configJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/TimingReport.java',
    label: 'TimingReport.java',
    category: 'Java Source',
    language: 'java',
    content: timingJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/BookingValidationException.java',
    label: 'BookingValidationException.java',
    category: 'Java Source',
    language: 'java',
    content: exceptionJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/BookingDiagnosticLogger.java',
    label: 'BookingDiagnosticLogger.java',
    category: 'Java Source',
    language: 'java',
    content: loggerJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/AppointmentRequest.java',
    label: 'AppointmentRequest.java',
    category: 'Java Source',
    language: 'java',
    content: requestJava,
  },
  {
    path: 'src/main/java/com/hospital/booking/AppointmentRecord.java',
    label: 'AppointmentRecord.java',
    category: 'Java Source',
    language: 'java',
    content: recordJava,
  },
  {
    path: 'src/test/java/com/hospital/booking/HospitalBookingTest.java',
    label: 'HospitalBookingTest.java',
    category: 'Tests & CI',
    language: 'java',
    content: testJava,
  },
  {
    path: '.github/workflows/ci.yml',
    label: 'ci.yml',
    category: 'Tests & CI',
    language: 'yaml',
    content: ciYml,
  },
  {
    path: '.gitignore',
    label: '.gitignore',
    category: 'Configuration & Build',
    language: 'text',
    content: gitignoreRaw,
  },
  {
    path: 'README.md',
    label: 'README.md',
    category: 'Documentation',
    language: 'markdown',
    content: readmeMd,
  },
];
