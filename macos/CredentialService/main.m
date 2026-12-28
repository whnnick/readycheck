#import <Foundation/Foundation.h>
#import <Security/Security.h>

@protocol ReadyCheckCredentialAccess
- (void)access:(NSString *)account operation:(NSString *)operation data:(NSData *)data
   interactive:(BOOL)interactive reply:(void (^)(int32_t, NSData *))reply;
@end

@interface CredentialService : NSObject <NSXPCListenerDelegate, ReadyCheckCredentialAccess>
@end

@implementation CredentialService
- (BOOL)listener:(NSXPCListener *)listener shouldAcceptNewConnection:(NSXPCConnection *)connection {
    NSString *peer = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CredentialPeer"];
    if (!peer.length) return NO;
    [connection setCodeSigningRequirement:peer];
    connection.exportedInterface = [NSXPCInterface interfaceWithProtocol:@protocol(ReadyCheckCredentialAccess)];
    connection.exportedObject = self;
    [connection resume];
    return YES;
}

- (void)access:(NSString *)account operation:(NSString *)operation data:(NSData *)data
   interactive:(BOOL)interactive reply:(void (^)(int32_t, NSData *))reply {
    if (![@[@"codex-oauth:oauth-token", @"deepseek:api-key"] containsObject:account]) {
        reply(errSecParam, nil);
        return;
    }
    // The legacy interaction flag is process-wide. Serialize calls from all client connections.
    @synchronized (self) {
        NSString *service = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CredentialNamespace"];
        NSMutableDictionary *query = [@{(__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
                                        (__bridge id)kSecAttrService: service,
                                        (__bridge id)kSecAttrAccount: account} mutableCopy];
        BOOL read = [operation isEqual:@"load"];
        OSStatus status = SecKeychainSetUserInteractionAllowed(read && interactive);
        if (status != errSecSuccess) { reply(status, nil); return; }
        CFTypeRef value = NULL;
        if (read) {
            query[(__bridge id)kSecReturnData] = @YES;
            query[(__bridge id)kSecMatchLimit] = (__bridge id)kSecMatchLimitOne;
            status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &value);
        } else if ([operation isEqual:@"save"] && data.length) {
            NSDictionary *update = @{(__bridge id)kSecValueData: data};
            [query addEntriesFromDictionary:update];
            status = SecItemAdd((__bridge CFDictionaryRef)query, NULL);
            if (status == errSecDuplicateItem) {
                [query removeObjectForKey:(__bridge id)kSecValueData];
                status = SecItemUpdate((__bridge CFDictionaryRef)query, (__bridge CFDictionaryRef)update);
            }
        } else if ([operation isEqual:@"remove"]) {
            status = SecItemDelete((__bridge CFDictionaryRef)query);
        } else {
            status = errSecParam;
        }
        SecKeychainSetUserInteractionAllowed(false);
        reply(status, CFBridgingRelease(value));
    }
}
@end

int main(void) {
    @autoreleasepool {
        CredentialService *service = [CredentialService new];
        NSXPCListener *listener = NSXPCListener.serviceListener;
        listener.delegate = service;
        [listener resume];
    }
    return 0;
}
