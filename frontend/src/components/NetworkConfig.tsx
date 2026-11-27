import React from 'react';
import { LaptopOutlined, ContainerOutlined, ArrowRightOutlined, CodeSandboxOutlined, GlobalOutlined, DockerOutlined } from '@ant-design/icons';

interface NetworkConfigProps {
  image?: string;
  composeFile?: string;
  network: {
    type: 'internal' | 'external' | 'mode' | 'unknown';
    mode?: string;
    networkName?: string;
    containerIPv4?: string;
    mappingSrcPort?: number;
    mappingDstIPv4?: string;
    mappingDstPort?: number;
    internalNetSegment?: string;
    externalIPv4?: string;
    externalIPv6?: string;
  };
}

const NetworkConfig: React.FC<NetworkConfigProps> = ({ network, image, composeFile }) => {
  const renderInternal = () => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', textAlign: 'center' }}>
      <div>
        <LaptopOutlined style={{ fontSize: '48px' }} />
        <p>{network.mappingDstIPv4}:{network.mappingDstPort}</p>
      </div>
      <ArrowRightOutlined style={{ fontSize: '24px', margin: '0 20px' }} />
      <div>
        <DockerOutlined style={{ fontSize: '48px' }} />
        <p>{network.containerIPv4 ?? network.networkName ?? network.internalNetSegment}{network.mappingSrcPort ? `:${network.mappingSrcPort}` : ''}<br /> container </p>
      </div>
    </div>
  );

  const renderExternal = () => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', textAlign: 'center' }}>
      <div>
        <GlobalOutlined style={{ fontSize: '48px' }} />
        <p>{network.externalIPv4 ?? network.networkName ?? '-'}<br />{network.externalIPv6}</p>
      </div>
      <ArrowRightOutlined style={{ fontSize: '24px', margin: '0 20px' }} />
      <div>
        <DockerOutlined style={{ fontSize: '48px' }} />
        <p> container </p>
      </div>
    </div>
  );

  const renderOther = () => (
    <p>{network.type === 'mode' ? `network_mode: ${network.mode}` : 'No network information'}</p>
  );

  const body = network.type === 'internal' ? renderInternal() : network.type === 'external' ? renderExternal() : renderOther();
  return (
    <>
      {(image || composeFile) && (
        <p style={{ marginBottom: 16 }}>
          {image && <>Image: <code>{image}</code></>}
          {image && composeFile && ' · '}
          {composeFile && <>Compose: <code>{composeFile}</code></>}
        </p>
      )}
      {body}
    </>
  );
};

export default NetworkConfig;